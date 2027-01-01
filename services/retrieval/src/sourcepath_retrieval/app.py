import os
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .contracts import CodeMatch, ErrorResponse, Health, InspectionRequest, InspectionResponse
from .retrieval.chunker import chunk_records
from .retrieval.embedder import embed_text
from .retrieval.indexer import hybrid_search, index_project
from .retrieval.types import SearchMatch

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


def _enable_generator() -> bool:
    if os.environ.get("GEMINI_API_KEY"):
        return True
    if not ENV_FILE.is_file():
        return False
    for line in ENV_FILE.read_text(encoding="utf-8-sig").splitlines():
        name, separator, value = line.strip().partition("=")
        if separator and name.strip() == "GEMINI_API_KEY":
            key = value.strip().strip('"').strip("'")
            if key:
                os.environ["GEMINI_API_KEY"] = key
                return True
    return False


def _generate_explanation(
    query: str,
    matches: list[SearchMatch],
    trace_events: list[dict[str, Any]],
    *,
    request_evidence: list[dict[str, Any]] | None = None,
) -> str | None:
    from .retrieval.generator import generateExplanation

    return generateExplanation(query, matches, trace_events, request_evidence=request_evidence)


app = FastAPI(
    title="Sourcepath retrieval boundary",
    version="0.1.0",
    docs_url="/docs",
    redoc_url=None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:3100", "http://localhost:3100"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
    allow_credentials=False,
)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, _exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content=ErrorResponse(
            code="invalid_request", message="Request validation failed."
        ).model_dump(),
    )


@app.get("/health", response_model=Health)
def health() -> Health:
    return Health()


@app.post(
    "/inspect",
    response_model=InspectionResponse,
    responses={422: {"model": ErrorResponse}},
)
def inspect(_request: InspectionRequest, request: Request) -> InspectionResponse | JSONResponse:
    configured = os.environ.get("SOURCEPATH_PROJECT_ROOT")
    try:
        root = Path(_request.project_path).resolve()
        authorized = (
            bool(configured)
            and root == Path(configured or "").resolve(strict=True)
            and root.is_dir()
            and request.url.hostname in {"127.0.0.1", "localhost"}
        )
    except (OSError, RuntimeError, ValueError):
        authorized = False
    if not authorized:
        return JSONResponse(
            status_code=403,
            content=ErrorResponse(
                code="project_scope", message="Select the project authorized by the launcher."
            ).model_dump(),
        )
    records = index_project(
        path=root,
    )

    chunks = chunk_records(records)
    texts = [chunk["text"] for chunk in chunks]
    embeddings = embed_text(texts)

    for chunk, embedding in zip(chunks, embeddings, strict=False):
        chunk["embedding_key"] = embedding

    matches = hybrid_search(chunks, _request.query, _request.button_label or _request.query)
    relative_matches: list[SearchMatch] = [
        {
            **match,
            "chunk": {
                **match["chunk"],
                "path": Path(match["chunk"]["path"]).resolve().relative_to(root).as_posix(),
            },
        }
        for match in matches
    ]
    results = [
        CodeMatch(
            score=match["score"],
            path=match["chunk"]["path"],
            start_line=match["chunk"]["start_line"],
            end_line=match["chunk"]["end_line"],
            text=match["chunk"]["text"],
        )
        for match in relative_matches
    ]

    explanation = None
    generation_status: Literal["skipped", "complete", "failed"] = "skipped"
    if _request.generate_explanation:
        if not _enable_generator():
            generation_status = "failed"
        else:
            try:
                explanation = _generate_explanation(
                    _request.query,
                    relative_matches,
                    [event.model_dump(mode="json") for event in _request.trace_events],
                    **(
                        {
                            "request_evidence": [
                                event.model_dump(mode="json", exclude_none=True)
                                for event in _request.request_evidence
                            ]
                        }
                        if _request.request_evidence
                        else {}
                    ),
                )
                generation_status = "complete" if explanation else "failed"
            except Exception:
                generation_status = "failed"

    return InspectionResponse(
        interaction_id=_request.interaction_id,
        mathces=results,
        explanation=explanation,
        generation_status=generation_status,
        trace_events=_request.trace_events,
    )

from pathlib import Path

from sentence_transformers.util import cos_sim

from .embedder import embed_text
from .types import Chunk, KeywordMatch, SearchMatch, SourceRecord


def findSourceFiles(root: Path) -> list[Path]:
    ts_files = list(root.rglob("*.ts"))
    tsx_files = list(root.rglob("*.tsx"))
    source_files = ts_files + tsx_files

    filtered_files = []

    for path in source_files:
        if "node_modules" not in path.parts and ".next" not in path.parts:
            filtered_files.append(path)
    return filtered_files


def create_file_record(path: Path) -> SourceRecord:
    return {"path": str(path), "text": path.read_text(encoding="utf-8")}


def index_project(path: Path) -> list[SourceRecord]:
    source_files = findSourceFiles(path)
    root = path.resolve()

    file_record = []

    for path in source_files:
        if not path.resolve().is_relative_to(root):
            continue
        file_record.append(create_file_record(path))

    return file_record


def search_records(records: list[Chunk], query: str) -> list[KeywordMatch]:
    matches: list[KeywordMatch] = []

    for record in records:
        lines = record["text"].splitlines()
        preview = ""

        for line in lines:
            if query.casefold() in line.casefold():
                preview = line.strip()
                break

        if query.casefold() in record["text"].casefold():
            matches.append(
                {
                    "path": record["path"],
                    "count": record["text"].casefold().count(query.casefold()),
                    "preview": preview,
                    "text": record["text"],
                    "start_line": record["start_line"],
                    "end_line": record["end_line"],
                }
            )

    matches.sort(key=lambda match: match["count"], reverse=True)
    return matches


def semantic_search(chunks: list[Chunk], queryTxt: str) -> list[SearchMatch]:
    embed_query = embed_text([queryTxt])[0]
    results: list[SearchMatch] = []

    for chunk in chunks:
        score = cos_sim(embed_query, chunk["embedding_key"]).item()
        results.append({"chunk": chunk, "score": score})

    results.sort(key=lambda result: result["score"], reverse=True)

    return results[:5]


def hybrid_search(chunks: list[Chunk], query: str, key_query: str) -> list[SearchMatch]:
    semantic_matches = semantic_search(chunks, query)
    keyword_matches = search_records(chunks, key_query)

    combined: dict[tuple[str, int, int], SearchMatch] = {}

    for rank, match in enumerate(semantic_matches, start=1):
        chunk = match["chunk"]
        key = (chunk["path"], chunk["start_line"], chunk["end_line"])
        combined[key] = {"chunk": chunk, "score": 1 / (60 + rank)}

    for rank, keyword_match in enumerate(keyword_matches[:5], start=1):
        key = (keyword_match["path"], keyword_match["start_line"], keyword_match["end_line"])
        if key in combined:
            combined[key]["score"] += 1 / (60 + rank)
        else:
            combined[key] = {"chunk": keyword_match, "score": 1 / (60 + rank)}
    results = list(combined.values())

    for result in results:
        path = result["chunk"]["path"]
        if path.endswith(".spec.ts") or path.endswith(".spec.tsx"):
            result["score"] *= 0.5

    results.sort(key=lambda result: result["score"], reverse=True)

    return results[:5]

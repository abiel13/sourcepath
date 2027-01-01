from importlib import import_module
from pathlib import Path

from fastapi.testclient import TestClient

api = import_module("sourcepath_retrieval.app")
client = TestClient(api.app)


def request(path: Path, *, generate: bool = False) -> dict[str, object]:
    return {
        "project_path": str(path),
        "interaction_id": "test-click",
        "query": "Find code for Add expense button on route /expenses",
        "button_label": "Add expense",
        "generate_explanation": generate,
    }


def stub_retrieval(monkeypatch, path: Path) -> None:
    monkeypatch.setenv("SOURCEPATH_PROJECT_ROOT", str(path))
    chunk = {
        "path": str(path / "src" / "expense-workspace.tsx"),
        "start_line": 61,
        "end_line": 80,
        "text": "<button onClick={() => setDialog({ kind: 'form' })}>Add expense</button>",
    }
    monkeypatch.setattr(api, "index_project", lambda path: [chunk])
    monkeypatch.setattr(api, "chunk_records", lambda records: [chunk.copy()])
    monkeypatch.setattr(api, "embed_text", lambda texts: [[0.1]])
    monkeypatch.setattr(
        api,
        "hybrid_search",
        lambda chunks, query, key_query: [{"chunk": chunks[0], "score": 0.032}],
    )


def test_health() -> None:
    assert client.get("/health").json() == {"status": "ok", "service": "retrieval"}


def test_missing_scope_rejects_before_indexing(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.delenv("SOURCEPATH_PROJECT_ROOT", raising=False)

    def unexpected_index(path: Path) -> None:
        raise AssertionError(f"Unexpected indexing of {path.name}")

    monkeypatch.setattr(api, "index_project", unexpected_index)
    result = client.post(
        "/inspect", json=request(tmp_path), headers={"host": "localhost"}
    )
    assert result.status_code == 403


def test_packaged_scope_rejects_other_directories_and_hosts(
    tmp_path: Path, monkeypatch
) -> None:
    allowed = tmp_path / "authorized"
    allowed.mkdir()
    monkeypatch.setenv("SOURCEPATH_PROJECT_ROOT", str(allowed))
    stub_retrieval(monkeypatch, allowed)
    local = {"host": "127.0.0.1:8100"}
    assert (
        client.post("/inspect", json=request(tmp_path), headers=local).status_code
        == 403
    )
    assert client.post("/inspect", json=request(allowed)).status_code == 403
    assert (
        client.post("/inspect", json=request(allowed), headers=local).status_code == 200
    )


def test_inspect_defaults_to_retrieval_only(tmp_path: Path, monkeypatch) -> None:
    stub_retrieval(monkeypatch, tmp_path)
    body = client.post(
        "/inspect", json=request(tmp_path), headers={"host": "localhost"}
    ).json()
    assert body["generation_status"] == "skipped"
    assert body["explanation"] is None
    assert body["mathces"][0]["path"] == "src/expense-workspace.tsx"
    assert body["mathces"][0]["start_line"] == 61
    assert body["mathces"][0]["end_line"] == 80


def test_generation_uses_ranked_relative_matches(tmp_path: Path, monkeypatch) -> None:
    stub_retrieval(monkeypatch, tmp_path)
    received = []
    monkeypatch.setattr(api, "_enable_generator", lambda: True)

    def generate(query, matches, trace_events, *, request_evidence):
        received.append((query, matches, trace_events, request_evidence))
        return "The handler opens the form (src/expense-workspace.tsx, lines 61–80)."

    monkeypatch.setattr(api, "_generate_explanation", generate)
    event = {
        "interaction_id": "test-click",
        "sequence": 1,
        "timestamp": "2026-12-30T00:00:00.000Z",
        "event_type": "handler_entered",
        "path": "src/components/expense-workspace.tsx",
        "line": 78,
        "column": 47,
        "handler_id": "src/components/expense-workspace.tsx:78:47",
    }
    evidence = {"request_id": "11111111-1111-1111-1111-111111111111", "method": "POST"}
    response = client.post(
        "/inspect",
        headers={"host": "localhost"},
        json={
            **request(tmp_path, generate=True),
            "trace_events": [event],
            "request_evidence": [
                {**evidence, "stage": "request"},
                {**evidence, "stage": "response", "status": 201},
            ],
        },
    )
    assert response.status_code == 200, response.json()
    body = response.json()
    assert body["generation_status"] == "complete"
    assert body["explanation"].startswith("The handler")
    assert received[0][1][0]["chunk"]["path"] == "src/expense-workspace.tsx"
    assert received[0][2][0]["event_type"] == "handler_entered"
    assert received[0][3][1]["status"] == 201
    assert body["trace_events"][0]["interaction_id"] == "test-click"


def test_generation_failure_keeps_matches(tmp_path: Path, monkeypatch) -> None:
    stub_retrieval(monkeypatch, tmp_path)
    monkeypatch.setattr(api, "_enable_generator", lambda: True)

    def fail(query, matches, trace_events):
        raise RuntimeError("model unavailable")

    monkeypatch.setattr(api, "_generate_explanation", fail)
    body = client.post(
        "/inspect", json=request(tmp_path, generate=True), headers={"host": "localhost"}
    ).json()
    assert body["generation_status"] == "failed"
    assert body["explanation"] is None
    assert len(body["mathces"]) == 1


def test_rejects_mismatched_or_unordered_trace(tmp_path: Path) -> None:
    event = {
        "interaction_id": "other-click",
        "sequence": 1,
        "timestamp": "2026-12-30T00:00:00.000Z",
        "event_type": "handler_entered",
        "path": "src/components/expense-workspace.tsx",
        "line": 78,
        "column": 47,
        "handler_id": "src/components/expense-workspace.tsx:78:47",
    }
    for invalid in (
        [event],
        [{**event, "interaction_id": "test-click", "sequence": 2}],
        [{**event, "interaction_id": "test-click", "path": "../secret.tsx"}],
    ):
        result = client.post(
            "/inspect", json={**request(tmp_path), "trace_events": invalid}
        )
        assert result.status_code == 422


def test_rejects_unsafe_paths() -> None:
    for path in [
        "../secret",
        "/tmp/../secret",
        "//server/share",
        "relative",
        "C:\\a\\..\\b",
    ]:
        result = client.post(
            "/inspect", json={**request(Path("/tmp/project")), "project_path": path}
        )
        assert result.status_code == 422
        assert result.json()["code"] == "invalid_request"


def test_rejects_extra_fields() -> None:
    result = client.post(
        "/inspect", json={**request(Path("/tmp/project")), "write": True}
    )
    assert result.status_code == 422


def test_cors_is_restricted() -> None:
    result = client.get("/health", headers={"Origin": "https://example.com"})
    assert "access-control-allow-origin" not in result.headers

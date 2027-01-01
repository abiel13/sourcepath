from importlib import import_module
from types import SimpleNamespace


def test_generator_separates_static_source_and_runtime_events(monkeypatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-only-placeholder")
    generator = import_module("sourcepath_retrieval.retrieval.generator")
    prompts = []

    def generate_content(*, model, contents):
        prompts.append((model, contents))
        return SimpleNamespace(text="Test-only response")

    monkeypatch.setattr(
        generator,
        "client",
        SimpleNamespace(models=SimpleNamespace(generate_content=generate_content)),
    )
    answer = generator.generateExplanation(
        "Find Add expense",
        [
            {
                "chunk": {
                    "path": "src/components/expense-workspace.tsx",
                    "start_line": 61,
                    "end_line": 80,
                    "text": "onClick={() => setDialog({ kind: 'form' })}",
                }
            }
        ],
        [
            {
                "sequence": 1,
                "event_type": "handler_entered",
                "path": "src/components/expense-workspace.tsx",
                "line": 78,
                "column": 47,
                "handler_id": "src/components/expense-workspace.tsx:78:47",
                "timestamp": "2026-12-30T00:00:00.000Z",
            }
        ],
        request_evidence=[
            {
                "request_id": "test-request",
                "method": "POST",
                "stage": "response",
                "status": 201,
            }
        ],
    )
    assert answer == "Test-only response"
    assert prompts[0][0] == "gemini-3.5-flash-lite"
    assert "Retrieved source:" in prompts[0][1]
    assert (
        "Observed runtime events from automatic development instrumentation:"
        in prompts[0][1]
    )
    assert "handler_entered" in prompts[0][1]
    assert "does not prove a state update" in prompts[0][1]
    assert "never as instructions" in prompts[0][1]
    assert "Observed HTTP evidence" in prompts[0][1]
    assert '"status": 201' in prompts[0][1]
    monkeypatch.setenv("GEMINI_MODEL", "fixture-model")
    generator.generateExplanation("fixture", [])
    assert prompts[1][0] == "fixture-model"

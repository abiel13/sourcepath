import os
from pathlib import Path
from typing import TypedDict

from .chunker import chunk_records
from .embedder import embed_text
from .indexer import hybrid_search, index_project


class EvalCase(TypedDict):
    name: str
    query: str
    keyword_query: str
    expected_file: str
    expected_line: int | None


eval_cases: list[EvalCase] = [
    {
        "name": "Homepage Add expense",
        "query": "Find code for Add expense button on route /",
        "keyword_query": "Add expense",
        "expected_file": "expense-workspace.tsx",
        "expected_line": 74,
    },
    {
        "name": "Expenses page Add expense",
        "query": "Find code for Add expense button on route /expenses",
        "keyword_query": "Add expense",
        "expected_file": "expense-workspace.tsx",
        "expected_line": 74,
    },
    {
        "name": "Homepage View all",
        "query": "Find code for View all link on route /",
        "keyword_query": "View all",
        "expected_file": "dashboard.tsx",
        "expected_line": 86,
    },
    {
        "name": "Paraphrased: Record new spending",
        "query": (
            "Find the control that opens the form to record a new spending entry on route /expenses"
        ),
        "keyword_query": "record a new spending entry",
        "expected_file": "expense-workspace.tsx",
        "expected_line": 74,
    },
    {
        "name": "Find Add expense E2E test",
        "query": "Find the Playwright end-to-end test for clicking the Add expense button",
        "keyword_query": "Add expense",
        "expected_file": "ledger.spec.ts",
        "expected_line": None,  # Verify the relevant test line in the returned chunk
    },
]


def main() -> None:
    project_path = Path(os.environ["SOURCEPATH_EVAL_PROJECT"])
    chunks = chunk_records(index_project(project_path))
    vectors = embed_text([chunk["text"] for chunk in chunks])
    for chunk, vec in zip(chunks, vectors, strict=False):
        chunk["embedding_key"] = vec

    case = eval_cases[1]
    matches = hybrid_search(chunks, case["query"], case["keyword_query"])
    for rank, match in enumerate(matches, start=1):
        print(rank, match["score"], match["chunk"]["path"])

    if os.environ.get("SOURCEPATH_ENABLE_GENERATION") == "1":
        from .generator import generateExplanation

        print(generateExplanation(case["query"], matches))


if __name__ == "__main__":
    main()

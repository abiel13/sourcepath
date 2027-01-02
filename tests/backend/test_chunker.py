from sourcepath_retrieval.retrieval.chunker import chunk_record


def test_chunk_text_preserves_source_line_boundaries() -> None:
    chunks = chunk_record(
        {"path": "src/example.ts", "text": "first\nsecond\nthird\n"}, 2
    )

    assert [
        (item["start_line"], item["end_line"], item["text"]) for item in chunks
    ] == [
        (1, 2, "first\nsecond"),
        (3, 3, "third"),
    ]

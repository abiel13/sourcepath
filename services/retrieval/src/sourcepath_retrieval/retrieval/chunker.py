from .types import Chunk, SourceRecord


def chunk_record(record: SourceRecord, chunk_size: int) -> list[Chunk]:
    lines = record["text"].splitlines()
    chunks = []

    for start in range(0, len(lines), chunk_size):
        chunk_lines = lines[start : start + chunk_size]

        chunk_text = "\n".join(chunk_lines)

        chunk: Chunk = {
            "path": record["path"],
            "start_line": start + 1,
            "end_line": start + len(chunk_lines),
            "text": chunk_text,
        }
        chunks.append(chunk)

    return chunks


def chunk_records(records: list[SourceRecord], chunk_size: int = 20) -> list[Chunk]:
    all_chunks = []

    for record in records:
        chunk = chunk_record(record, chunk_size)
        all_chunks.extend(chunk)

    return all_chunks

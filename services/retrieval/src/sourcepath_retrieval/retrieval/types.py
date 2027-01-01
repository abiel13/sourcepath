from typing import NotRequired, TypedDict


class SourceRecord(TypedDict):
    path: str
    text: str


class Chunk(SourceRecord):
    start_line: int
    end_line: int
    embedding_key: NotRequired[list[float]]


class KeywordMatch(Chunk):
    count: int
    preview: str


class SearchMatch(TypedDict):
    chunk: Chunk
    score: float

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Event

import pytest

from sourcepath_retrieval.retrieval import embedder


class Vector:
    def tolist(self) -> list[float]:
        return [0.25, 0.75]


class Model:
    def encode(self, texts: list[str]) -> list[Vector]:
        return [Vector() for _ in texts]


def test_concurrent_cache_updates_are_serialized(tmp_path: Path, monkeypatch) -> None:
    started, release = Event(), Event()

    class BlockingModel(Model):
        def encode(self, texts: list[str]) -> list[Vector]:
            if texts == ["first"]:
                started.set()
                assert release.wait(timeout=10)
            return super().encode(texts)

    cache = tmp_path / "embedding_cache.json"
    monkeypatch.setattr(embedder, "model", BlockingModel())
    monkeypatch.setattr(embedder, "embedding_cache", {})
    monkeypatch.setattr(embedder, "embed_path", cache)
    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(embedder.embed_text, ["first"])
        assert started.wait(timeout=10)
        second = pool.submit(embedder.embed_text, ["second"])
        release.set()
        assert first.result() == [[0.25, 0.75]]
        assert second.result() == [[0.25, 0.75]]
    assert json.loads(cache.read_text()) == {
        "first": [0.25, 0.75],
        "second": [0.25, 0.75],
    }


def test_failed_cache_replace_preserves_previous_state(
    tmp_path: Path, monkeypatch
) -> None:
    cache = tmp_path / "embedding_cache.json"
    cache.write_text('{"old": [1.0]}')
    monkeypatch.setattr(embedder, "model", Model())
    monkeypatch.setattr(embedder, "embedding_cache", {"old": [1.0]})
    monkeypatch.setattr(embedder, "embed_path", cache)

    def fail_replace(*_args: object) -> None:
        raise OSError("fixture failure")

    monkeypatch.setattr(embedder.os, "replace", fail_replace)
    with pytest.raises(OSError, match="fixture failure"):
        embedder.embed_text(["new"])
    assert embedder.embedding_cache == {"old": [1.0]}
    assert json.loads(cache.read_text()) == {"old": [1.0]}
    assert list(tmp_path.iterdir()) == [cache]

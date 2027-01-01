from __future__ import annotations

import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Lock
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from sentence_transformers import SentenceTransformer

model: SentenceTransformer | None = None
_cache_lock = Lock()

embed_path = Path("embedding_cache.json")

embedding_cache: dict[str, list[float]]
if embed_path.exists():
    with open(embed_path) as f:
        embedding_cache = json.load(f)
else:
    embedding_cache = {}


def embed_text(text: list[str]) -> list[list[float]]:
    global model
    # FastAPI runs synchronous requests in a thread pool. Serialize cache updates
    # and model initialization within this single-worker local service.
    with _cache_lock:
        missing_text = [t for t in text if t not in embedding_cache]
        if missing_text:
            if model is None:
                from sentence_transformers import SentenceTransformer

                model = SentenceTransformer("BAAI/bge-small-en-v1.5", device="cpu")
            vector = model.encode(missing_text)
            updated = embedding_cache.copy()
            for t, vec in zip(missing_text, vector, strict=False):
                updated[t] = vec.tolist()
            temporary: Path | None = None
            try:
                with NamedTemporaryFile(
                    mode="w", encoding="utf-8", dir=embed_path.parent, delete=False
                ) as f:
                    temporary = Path(f.name)
                    json.dump(updated, f)
                os.replace(temporary, embed_path)
            finally:
                if temporary is not None:
                    temporary.unlink(missing_ok=True)
            embedding_cache.update(updated)

        return [embedding_cache[t] for t in text]

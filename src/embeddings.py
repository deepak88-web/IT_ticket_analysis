"""Turn text into vectors with the OpenAI embedding model.

The API key is read from the .env file (OPENAI_API_KEY).
Run from the project root to check it:  python -m src.embeddings
"""
import hashlib
import os
from pathlib import Path

import numpy as np
from dotenv import load_dotenv
from openai import OpenAI

from src.llm import get_api_key

EMBEDDING_MODEL = "text-embedding-3-small"
BATCH_SIZE = 200  # how many texts to send in one request
DEFAULT_DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_DIR = Path(os.environ.get("APP_DATA_DIR", DEFAULT_DATA_DIR))
CACHE_FILE = DATA_DIR / "ticket_vectors.npy"
FINGERPRINT_FILE = CACHE_FILE.with_suffix(".sha256")  # says which texts the cache was built from

load_dotenv()


def get_client() -> OpenAI:
    """Create a client for the current request so one user's key cannot leak to another."""
    return OpenAI(api_key=get_api_key())


def embed(texts: list[str]) -> np.ndarray:
    """Take a list of texts.
    Returns one unit-length vector per text, as an array with one row per text."""
    vectors = []
    client = get_client()
    for start in range(0, len(texts), BATCH_SIZE):
        batch = texts[start:start + BATCH_SIZE]
        response = client.embeddings.create(model=EMBEDDING_MODEL, input=batch)
        vectors.extend(item.embedding for item in response.data)
    array = np.array(vectors, dtype=np.float32)
    return array / np.linalg.norm(array, axis=1, keepdims=True)


def fingerprint(texts: list[str]) -> str:
    """Take the texts to embed.
    Returns a short hash of the model name and every text, which changes when any text changes."""
    content = EMBEDDING_MODEL + "\n" + "\n".join(texts)
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def embed_tickets(texts: list[str]) -> np.ndarray:
    """Take the text of every searchable ticket.
    Returns their vectors: from the cache when it was built from exactly these texts, else freshly made."""
    expected = fingerprint(texts)
    if CACHE_FILE.exists() and FINGERPRINT_FILE.exists():
        if FINGERPRINT_FILE.read_text(encoding="utf-8").strip() == expected:
            return np.load(CACHE_FILE)
    vectors = embed(texts)
    CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
    np.save(CACHE_FILE, vectors)
    FINGERPRINT_FILE.write_text(expected, encoding="utf-8")
    return vectors


if __name__ == "__main__":
    result = embed(["VPN keeps disconnecting", "Cannot stay connected to remote access"])
    print("Vectors:", result.shape)
    print("Similarity of the two sentences:", round(float(result[0] @ result[1]), 3))

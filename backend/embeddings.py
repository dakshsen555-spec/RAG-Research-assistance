import hashlib
import math
import re
from google import genai
from google.genai import types
from config import GEMINI_API_KEY, EMBEDDING_DIM, is_valid_key

def _fallback_embedding(text: str, dim: int = EMBEDDING_DIM) -> list[float]:
    vec = [0.0] * dim
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    if not tokens:
        vec[0] = 1.0
        return vec
    for token in tokens:
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "little") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign
        for i in range(len(token) - 2):
            tri = token[i : i + 3]
            tri_digest = hashlib.md5(tri.encode("utf-8")).digest()
            tri_idx = int.from_bytes(tri_digest[:4], "little") % dim
            vec[tri_idx] += 0.5
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]

def embed_texts(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    if is_valid_key(GEMINI_API_KEY):
        try:
            client = genai.Client(api_key=GEMINI_API_KEY)
            results = []
            for i in range(0, len(texts), 50):
                batch = texts[i : i + 50]
                response = client.models.embed_content(
                    model="gemini-embedding-001",
                    contents=batch,
                    config=types.EmbedContentConfig(output_dimensionality=EMBEDDING_DIM),
                )
                for emb in response.embeddings:
                    results.append(list(emb.values))
            if len(results) == len(texts):
                return results
        except Exception:
            pass
    return [_fallback_embedding(t) for t in texts]

def embed_query(query: str) -> list[float]:
    vectors = embed_texts([query])
    return vectors[0] if vectors else _fallback_embedding(query)

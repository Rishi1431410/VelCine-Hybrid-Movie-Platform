from typing import List, Tuple
import numpy as np


class ContentTower:
    """
    Semantic Content Tower (Blueprint §3.1 Stage 1)
    Performs fast cosine similarity between 384-dimensional user taste vectors
    (or mood query vectors) and item embeddings.
    """

    @staticmethod
    def cosine_similarity(v1: np.ndarray, v2: np.ndarray) -> float:
        norm1 = np.linalg.norm(v1)
        norm2 = np.linalg.norm(v2)
        if norm1 == 0 or norm2 == 0:
            return 0.0
        return float(np.dot(v1, v2) / (norm1 * norm2))

    @staticmethod
    def batch_cosine_similarity(query: np.ndarray, matrix: np.ndarray) -> np.ndarray:
        """
        Computes cosine similarity between a single 384-dim query and an (N, 384) item matrix.
        """
        if len(matrix) == 0:
            return np.array([])
        q_norm = np.linalg.norm(query)
        if q_norm == 0:
            return np.zeros(len(matrix))

        m_norms = np.linalg.norm(matrix, axis=1)
        # Avoid division by zero
        m_norms = np.where(m_norms == 0, 1e-9, m_norms)

        dots = np.dot(matrix, query)
        return dots / (m_norms * q_norm)

    @staticmethod
    def retrieve_candidates(
        user_vector: np.ndarray,
        item_matrix: np.ndarray,
        item_ids: List[str],
        top_k: int = 200,
    ) -> List[Tuple[str, float]]:
        """
        Stage 1 retrieval returning top-K candidate IDs and similarity scores.
        """
        sims = ContentTower.batch_cosine_similarity(user_vector, item_matrix)
        if len(sims) == 0:
            return []

        top_indices = np.argsort(sims)[::-1][:top_k]
        return [(item_ids[i], float(sims[i])) for i in top_indices]

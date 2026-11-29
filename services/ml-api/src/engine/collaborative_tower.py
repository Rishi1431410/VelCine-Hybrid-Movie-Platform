from typing import Optional, List
import numpy as np


class CollaborativeTower:
    """
    Collaborative Filtering Tower (Blueprint §3.1 Stage 1)
    Computes latent factor dot product (p_u * q_i) using trained ALS/SVD++ factors.
    Falls back gracefully to baseline popularity / rating priors for cold-start users.
    """

    @staticmethod
    def predict_user_item_score(
        user_factors: Optional[np.ndarray],
        item_factors: Optional[np.ndarray],
        baseline_rating: float = 3.5,
    ) -> float:
        """
        Computes latent factor score. If either factor is missing (cold start),
        returns normalized baseline score (0.0 to 1.0).
        """
        if user_factors is None or item_factors is None:
            # Baseline prior normalized between 1-5 stars to 0.0-1.0
            return (baseline_rating - 1.0) / 4.0

        if len(user_factors) != len(item_factors):
            return 0.5

        # Factor dot product bounded via sigmoid to [0, 1]
        dot = float(np.dot(user_factors, item_factors))
        return 1.0 / (1.0 + np.exp(-dot))

    @staticmethod
    def train_mock_factors(n_users: int = 50, n_items: int = 20, latent_dim: int = 32):
        """
        Deterministic latent factor generator for tests and seed catalogs.
        """
        np.random.seed(42)
        user_factors = np.random.normal(0, 0.1, (n_users, latent_dim))
        item_factors = np.random.normal(0, 0.1, (n_items, latent_dim))
        return user_factors, item_factors

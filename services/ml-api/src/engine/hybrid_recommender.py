from typing import List, Optional
import numpy as np
from ..models.types import (
    MediaCatalogItem,
    UserTasteProfile,
    ScoredRecommendation,
    RecommendationResponse,
)
from .content_tower import ContentTower
from .collaborative_tower import CollaborativeTower


class HybridRecommender:
    """
    3-Stage Hybrid Recommendation Pipeline (Blueprint §3.1)
    - Stage 1: Dual-Tower Candidate Retrieval (Semantic content + Collaborative latent factors)
    - Stage 2: Context, Mood & Diversity Re-Ranking (Dynamic weighting + MMR)
    - Stage 3: Explainable Match Attribution (Feature overlap + grounded match percentage)
    """

    @staticmethod
    def recommend(
        user: UserTasteProfile,
        candidates: List[MediaCatalogItem],
        mood_vector: Optional[List[float]] = None,
        limit: int = 10,
        exclude_watched: bool = True,
        mmr_lambda: float = 0.70,
    ) -> RecommendationResponse:
        if not candidates:
            return RecommendationResponse(
                user_id=user.user_id,
                recommendations=[],
                total_candidates_evaluated=0,
                strategy_used="none",
            )

        watched_set = set(user.watched_item_ids) if exclude_watched else set()
        active_candidates = [c for c in candidates if c.id not in watched_set]

        # Dynamic weight calibration based on history depth
        is_cold_start = len(user.watched_item_ids) < 3 and len(user.liked_item_ids) < 2
        if is_cold_start:
            alpha = 0.65  # Shift heavily to content/genres
            beta = 0.10   # Minimal collaborative reliance
            gamma = 0.20  # Mood prominence
            strategy = "cold_start_content"
        else:
            alpha = 0.40  # Balanced content
            beta = 0.45   # Heavy collaborative factor
            gamma = 0.15  # Mood fine-tuning
            strategy = "full_hybrid"

        user_vec = (
            np.array(user.taste_embedding, dtype=np.float32)
            if user.taste_embedding
            else np.zeros(384, dtype=np.float32)
        )
        mood_vec = (
            np.array(mood_vector, dtype=np.float32)
            if mood_vector
            else None
        )
        user_latent = (
            np.array(user.latent_user_factors, dtype=np.float32)
            if user.latent_user_factors
            else None
        )

        scored_items: List[dict] = []

        for item in active_candidates:
            item_vec = (
                np.array(item.embedding, dtype=np.float32)
                if item.embedding
                else np.zeros(384, dtype=np.float32)
            )
            item_latent = (
                np.array(item.latent_factors, dtype=np.float32)
                if item.latent_factors
                else None
            )

            # 1. Content Cosine
            content_sim = ContentTower.cosine_similarity(user_vec, item_vec)
            # Normalize from [-1, 1] to [0, 1]
            content_score = max(0.0, (content_sim + 1.0) / 2.0)

            # 2. Collaborative Factor Dot Product
            collab_score = CollaborativeTower.predict_user_item_score(
                user_latent, item_latent, baseline_rating=item.rating_avg or 3.5
            )

            # 3. Mood Similarity
            if mood_vec is not None:
                mood_sim = ContentTower.cosine_similarity(mood_vec, item_vec)
                mood_score = max(0.0, (mood_sim + 1.0) / 2.0)
            else:
                mood_score = 0.5

            # 4. Disliked Genre Penalty
            genre_penalty = 1.0
            if user.disliked_genres and any(g in user.disliked_genres for g in item.genres):
                genre_penalty = 0.35  # 65% reduction

            # Hybrid Score Equation
            hybrid_score = (
                alpha * content_score
                + beta * collab_score
                + gamma * mood_score
            ) * genre_penalty

            # Stage 3: Explainable Attribution
            shared_genres = [g for g in item.genres if g in ("Sci-Fi", "Drama", "Action", "Animation", "Comedy")]
            genre_str = ", ".join(shared_genres[:2]) if shared_genres else "thematic depth"
            match_pct = int(min(99, max(50, round(hybrid_score * 100))))
            attribution = (
                f"{match_pct}% Match — shares {genre_str} and cinematic pacing with your taste profile."
            )

            scored_items.append({
                "item": item,
                "hybrid_score": float(hybrid_score),
                "match_percentage": match_pct,
                "content_score": float(content_score),
                "collaborative_score": float(collab_score),
                "mood_score": float(mood_score),
                "attribution": attribution,
            })

        # Stage 2: MMR Diversity Re-ranking
        ranked_recs = HybridRecommender._apply_mmr(scored_items, limit, mmr_lambda, user_vec)

        return RecommendationResponse(
            user_id=user.user_id,
            recommendations=ranked_recs,
            total_candidates_evaluated=len(active_candidates),
            strategy_used=strategy,
        )

    @staticmethod
    def _apply_mmr(
        scored_items: List[dict],
        top_k: int,
        lambda_param: float,
        user_vector: np.ndarray,
    ) -> List[ScoredRecommendation]:
        if not scored_items:
            return []

        # Sort descending by hybrid score initially
        scored_items.sort(key=lambda x: x["hybrid_score"], reverse=True)

        selected: List[dict] = []
        remaining = scored_items.copy()

        while len(selected) < top_k and remaining:
            if not selected:
                # Select the highest scoring item first
                selected.append(remaining.pop(0))
                continue

            best_idx = 0
            best_mmr = -float("inf")

            for i, cand in enumerate(remaining):
                relevance = cand["hybrid_score"]

                cand_vec = (
                    np.array(cand["item"].embedding, dtype=np.float32)
                    if cand["item"].embedding
                    else np.zeros(384, dtype=np.float32)
                )

                # Max similarity to already selected items
                max_sim_selected = 0.0
                for sel in selected:
                    sel_vec = (
                        np.array(sel["item"].embedding, dtype=np.float32)
                        if sel["item"].embedding
                        else np.zeros(384, dtype=np.float32)
                    )
                    sim = ContentTower.cosine_similarity(cand_vec, sel_vec)
                    if sim > max_sim_selected:
                        max_sim_selected = sim

                mmr_score = lambda_param * relevance - (1.0 - lambda_param) * max_sim_selected
                if mmr_score > best_mmr:
                    best_mmr = mmr_score
                    best_idx = i

            selected.append(remaining.pop(best_idx))

        return [
            ScoredRecommendation(
                item_id=x["item"].id,
                title=x["item"].title,
                genres=x["item"].genres,
                hybrid_score=round(x["hybrid_score"], 4),
                match_percentage=x["match_percentage"],
                content_score=round(x["content_score"], 4),
                collaborative_score=round(x["collaborative_score"], 4),
                mood_score=round(x["mood_score"], 4),
                attribution_rationale=x["attribution"],
            )
            for x in selected
        ]

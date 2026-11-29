from typing import List, Dict, Any
import numpy as np
from ..models.types import (
    GroupMemberProfile,
    MediaCatalogItem,
    GroupConsensusResponse,
)
from .content_tower import ContentTower


class GroupConsensusRecommender:
    """
    Watch-Party Group Recommender (Blueprint §3.2)
    Combines Average Satisfaction and Least-Misery aggregation across room members G:
    GroupScore(G, i) = 0.6 * (1 / |G|) * ∑ Score(u, i) + 0.4 * min Score(u, i)
    """

    @staticmethod
    def compute_ballot(
        room_code: str,
        members: List[GroupMemberProfile],
        candidates: List[MediaCatalogItem],
        limit: int = 3,
    ) -> GroupConsensusResponse:
        if not members or not candidates:
            return GroupConsensusResponse(
                room_code=room_code,
                ballot=[],
                member_count=len(members),
                aggregation_formula="0.6 * Avg + 0.4 * Min",
            )

        scored_ballot: List[Dict[str, Any]] = []

        for item in candidates:
            item_vec = np.array(item.embedding, dtype=np.float32) if item.embedding else np.zeros(384, dtype=np.float32)
            member_scores: Dict[str, float] = {}
            sum_score = 0.0
            min_score = float("inf")
            least_satisfied_member = members[0].user_name

            for member in members:
                m_vec = np.array(member.taste_embedding, dtype=np.float32) if member.taste_embedding else np.zeros(384, dtype=np.float32)
                sim = ContentTower.cosine_similarity(m_vec, item_vec)
                user_score = max(0.0, (sim + 1.0) / 2.0)

                # Penalize disliked genres
                if member.disliked_genres and any(g in member.disliked_genres for g in item.genres):
                    user_score *= 0.35

                # Penalize recently watched
                if member.recent_watched_ids and item.id in member.recent_watched_ids:
                    user_score *= 0.15

                member_scores[member.user_name] = round(float(user_score), 3)
                sum_score += user_score

                if user_score < min_score:
                    min_score = user_score
                    least_satisfied_member = member.user_name

            avg_score = sum_score / len(members)
            group_score = 0.6 * avg_score + 0.4 * min_score

            rationale = (
                f"{int(round(group_score * 100))}% Room Consensus — "
                f"protects against vetoes (lowest: {least_satisfied_member} at {int(round(min_score * 100))}%)"
            )

            scored_ballot.append({
                "item_id": item.id,
                "title": item.title,
                "genres": item.genres,
                "group_score": round(float(group_score), 4),
                "match_percentage": int(round(group_score * 100)),
                "average_satisfaction": round(float(avg_score), 4),
                "least_misery_score": round(float(min_score), 4),
                "member_scores": member_scores,
                "rationale": rationale,
            })

        scored_ballot.sort(key=lambda x: x["group_score"], reverse=True)
        top_ballot = scored_ballot[:limit]

        return GroupConsensusResponse(
            room_code=room_code,
            ballot=top_ballot,
            member_count=len(members),
            aggregation_formula="GroupScore(G, i) = 0.6 * Avg(Score) + 0.4 * Min(Score)",
        )

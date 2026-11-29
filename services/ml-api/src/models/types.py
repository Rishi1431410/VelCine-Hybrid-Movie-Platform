from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class MediaCatalogItem(BaseModel):
    id: str
    title: str
    overview: Optional[str] = None
    genres: List[str] = Field(default_factory=list)
    release_year: Optional[int] = None
    rating_avg: Optional[float] = None
    embedding: List[float] = Field(default_factory=list)  # 384-dimensional vector
    latent_factors: Optional[List[float]] = None  # 32-dimensional collaborative factor


class UserTasteProfile(BaseModel):
    user_id: str
    taste_embedding: Optional[List[float]] = None  # 384-dimensional user centroid
    latent_user_factors: Optional[List[float]] = None  # 32-dimensional latent user factor
    liked_item_ids: List[str] = Field(default_factory=list)
    watched_item_ids: List[str] = Field(default_factory=list)
    disliked_genres: List[str] = Field(default_factory=list)
    preferred_languages: List[str] = Field(default_factory=list)


class RecommendationRequest(BaseModel):
    user: UserTasteProfile
    candidate_items: Optional[List[MediaCatalogItem]] = None
    mood_prompt: Optional[str] = None
    mood_vector: Optional[List[float]] = None
    limit: int = 10
    exclude_watched: bool = True
    mmr_diversity_lambda: float = 0.70


class ScoredRecommendation(BaseModel):
    item_id: str
    title: str
    genres: List[str]
    hybrid_score: float
    match_percentage: int
    content_score: float
    collaborative_score: float
    mood_score: float
    attribution_rationale: str


class RecommendationResponse(BaseModel):
    user_id: str
    recommendations: List[ScoredRecommendation]
    total_candidates_evaluated: int
    strategy_used: str  # "cold_start_content" | "collaborative" | "full_hybrid"


class GroupMemberProfile(BaseModel):
    user_id: str
    user_name: str
    taste_embedding: List[float]
    disliked_genres: List[str] = Field(default_factory=list)
    recent_watched_ids: List[str] = Field(default_factory=list)


class GroupConsensusRequest(BaseModel):
    room_code: str
    members: List[GroupMemberProfile]
    candidates: Optional[List[MediaCatalogItem]] = None
    limit: int = 3


class GroupConsensusResponse(BaseModel):
    room_code: str
    ballot: List[Dict[str, Any]]
    member_count: int
    aggregation_formula: str


class EvaluationMetrics(BaseModel):
    precision_at_10: float
    recall_at_10: float
    ndcg_at_10: float
    rmse: float
    catalog_coverage_pct: float
    active_test_users: int
    ab_comparison: Dict[str, Dict[str, float]]

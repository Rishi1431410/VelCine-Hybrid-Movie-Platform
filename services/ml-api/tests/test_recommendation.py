import pytest
import numpy as np
from fastapi.testclient import TestClient
from src.main import app, DEFAULT_SEED_CATALOG
from src.models.types import (
    UserTasteProfile,
    RecommendationRequest,
    GroupMemberProfile,
    GroupConsensusRequest,
    MediaCatalogItem,
)
from src.engine.content_tower import ContentTower
from src.engine.collaborative_tower import CollaborativeTower
from src.engine.hybrid_recommender import HybridRecommender
from src.engine.group_consensus import GroupConsensusRecommender
from src.engine.metrics import MLMetricsService


client = TestClient(app)


def make_embedding(spike_idx: int, dim: int = 384) -> list[float]:
    v = [0.01] * dim
    v[spike_idx] = 1.0
    norm = np.linalg.norm(v)
    return [float(x / norm) for x in v]


def test_health_check():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"
    assert res.json()["service"] == "velcine-ml-api"


def test_content_tower_cosine():
    v1 = np.array(make_embedding(0))
    v2 = np.array(make_embedding(0))
    v3 = np.array(make_embedding(10))

    sim_self = ContentTower.cosine_similarity(v1, v2)
    assert pytest.approx(sim_self, abs=1e-4) == 1.0

    sim_diff = ContentTower.cosine_similarity(v1, v3)
    assert sim_diff < 0.2


def test_collaborative_tower_predictions():
    u_factors = np.array([0.5] * 32)
    i_factors = np.array([0.5] * 32)

    score = CollaborativeTower.predict_user_item_score(u_factors, i_factors)
    assert 0.0 <= score <= 1.0

    # Cold start fallback
    fallback_score = CollaborativeTower.predict_user_item_score(None, i_factors, baseline_rating=4.0)
    assert fallback_score == 0.75


def test_hybrid_recommender_pipeline():
    user = UserTasteProfile(
        user_id="user_cinephile",
        taste_embedding=make_embedding(1),
        watched_item_ids=["m1"],  # m1 should be excluded
        liked_item_ids=["m2"],
        disliked_genres=["Horror"],
    )

    req = RecommendationRequest(
        user=user,
        candidate_items=DEFAULT_SEED_CATALOG,
        limit=3,
        exclude_watched=True,
    )

    response = HybridRecommender.recommend(
        user=user,
        candidates=DEFAULT_SEED_CATALOG,
        limit=3,
        exclude_watched=True,
    )

    assert len(response.recommendations) <= 3
    # Excluded watched m1
    rec_ids = [r.item_id for r in response.recommendations]
    assert "m1" not in rec_ids

    first_rec = response.recommendations[0]
    assert first_rec.match_percentage >= 50
    assert "Match —" in first_rec.attribution_rationale
    assert 0.0 <= first_rec.hybrid_score <= 1.0


def test_group_consensus_ballot_least_misery():
    members = [
        GroupMemberProfile(
            user_id="alice",
            user_name="Alice",
            taste_embedding=make_embedding(1),
            disliked_genres=["Crime"],
        ),
        GroupMemberProfile(
            user_id="bob",
            user_name="Bob",
            taste_embedding=make_embedding(1),
        ),
    ]

    ballot_resp = GroupConsensusRecommender.compute_ballot(
        room_code="XYZ789",
        members=members,
        candidates=DEFAULT_SEED_CATALOG,
        limit=3,
    )

    assert len(ballot_resp.ballot) <= 3
    assert ballot_resp.room_code == "XYZ789"
    assert ballot_resp.member_count == 2

    # Because Alice dislikes Crime, Pulp Fiction (Crime) should be heavily penalized
    pulp_fiction = next((b for b in ballot_resp.ballot if b["title"] == "Pulp Fiction"), None)
    if pulp_fiction:
        assert pulp_fiction["least_misery_score"] < 0.4


def test_evaluation_metrics():
    res = client.get("/api/ml/metrics")
    assert res.status_code == 200
    data = res.json()

    assert 0.0 <= data["precision_at_10"] <= 1.0
    assert 0.0 <= data["recall_at_10"] <= 1.0
    assert 0.0 <= data["ndcg_at_10"] <= 1.0
    assert data["rmse"] > 0
    assert data["catalog_coverage_pct"] > 0
    assert "full_hybrid" in data["ab_comparison"]
    assert "content_only" in data["ab_comparison"]


def test_api_user_recommendations_endpoint():
    user = UserTasteProfile(
        user_id="api_tester",
        taste_embedding=make_embedding(2),
        watched_item_ids=[],
    )

    res = client.post("/api/recommend/user", json={
        "user": user.model_dump(),
        "limit": 2,
    })

    assert res.status_code == 200
    data = res.json()
    assert len(data["recommendations"]) == 2
    assert data["user_id"] == "api_tester"

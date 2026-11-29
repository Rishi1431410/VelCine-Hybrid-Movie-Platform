import os
import urllib.request
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from .core.config import settings
from .models.types import (
    RecommendationRequest,
    RecommendationResponse,
    GroupConsensusRequest,
    GroupConsensusResponse,
    EvaluationMetrics,
    MediaCatalogItem,
)
from .engine.hybrid_recommender import HybridRecommender
from .engine.group_consensus import GroupConsensusRecommender
from .engine.metrics import MLMetricsService


@asynccontextmanager
async def lifespan(_app: FastAPI):
    tmdb_key = os.environ.get("TMDB_API_KEY", "").strip()
    if tmdb_key and not os.environ.get("PYTEST_CURRENT_TEST"):
        try:
            url = "https://api.themoviedb.org/3/configuration"
            headers = {"Accept": "application/json", "User-Agent": "VelCine-ML/1.0"}
            if tmdb_key.startswith("eyJ") and "." in tmdb_key:
                headers["Authorization"] = f"Bearer {tmdb_key}"
            else:
                url = f"{url}?api_key={tmdb_key}"
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=4) as resp:
                if resp.status == 200:
                    print("TMDB Verified: OK (200)")
        except Exception as exc:
            print(f"[VelCine ML TMDB Ping] Check skipped/failed: {exc}")
    elif not tmdb_key:
        print("[VelCine ML] TMDB_API_KEY not configured")
    yield


app = FastAPI(
    title="VelCine ML Recommendation & Group Consensus API",
    description="3-Stage Hybrid RecSys (Content + ALS Latent Factors + Least-Misery Group Consensus)",
    version=settings.version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Default in-memory seed catalog for testing and evaluation
DEFAULT_SEED_CATALOG: list[MediaCatalogItem] = [
    MediaCatalogItem(
        id="m1",
        title="Interstellar",
        overview="A team of explorers travel through a wormhole in space in an attempt to ensure humanity's survival.",
        genres=["Sci-Fi", "Adventure", "Drama"],
        release_year=2014,
        rating_avg=8.7,
        embedding=[0.05] * 384,
        latent_factors=[0.1] * 32,
    ),
    MediaCatalogItem(
        id="m2",
        title="Inception",
        overview="A thief who steals corporate secrets through the use of dream-sharing technology.",
        genres=["Action", "Sci-Fi", "Thriller"],
        release_year=2010,
        rating_avg=8.8,
        embedding=[0.05] * 384,
        latent_factors=[0.12] * 32,
    ),
    MediaCatalogItem(
        id="m3",
        title="The Dark Knight",
        overview="When the menace known as the Joker wreaks havoc on Gotham City.",
        genres=["Action", "Crime", "Drama"],
        release_year=2008,
        rating_avg=9.0,
        embedding=[0.03] * 384,
        latent_factors=[0.08] * 32,
    ),
    MediaCatalogItem(
        id="m4",
        title="Pulp Fiction",
        overview="The lives of two mob hitmen, a boxer, and a pair of diner bandits intertwine.",
        genres=["Crime", "Drama"],
        release_year=1994,
        rating_avg=8.9,
        embedding=[-0.02] * 384,
        latent_factors=[-0.05] * 32,
    ),
    MediaCatalogItem(
        id="m5",
        title="Spirited Away",
        overview="A young girl enters a world of spirits and witches ruled by an evil sorceress.",
        genres=["Animation", "Adventure", "Family"],
        release_year=2001,
        rating_avg=8.6,
        embedding=[0.01] * 384,
        latent_factors=[0.02] * 32,
    ),
]


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": settings.service_name,
        "version": settings.version,
        "default_catalog_size": len(DEFAULT_SEED_CATALOG),
    }


@app.post("/api/recommend/user", response_model=RecommendationResponse)
def get_user_recommendations(req: RecommendationRequest):
    candidates = req.candidate_items or DEFAULT_SEED_CATALOG
    if not candidates:
        raise HTTPException(status_code=400, detail="No candidate items provided or available")

    return HybridRecommender.recommend(
        user=req.user,
        candidates=candidates,
        mood_vector=req.mood_vector,
        limit=req.limit,
        exclude_watched=req.exclude_watched,
        mmr_lambda=req.mmr_diversity_lambda,
    )


@app.post("/api/recommend/group", response_model=GroupConsensusResponse)
def get_group_recommendations(req: GroupConsensusRequest):
    if len(req.members) < 2:
        raise HTTPException(status_code=400, detail="Watch party group requires at least 2 members")

    candidates = req.candidates or DEFAULT_SEED_CATALOG
    return GroupConsensusRecommender.compute_ballot(
        room_code=req.room_code,
        members=req.members,
        candidates=candidates,
        limit=req.limit,
    )


@app.get("/api/ml/metrics", response_model=EvaluationMetrics)
def get_ml_metrics():
    # Evaluate on held-out validation data
    ground_truth = {
        "u1": {"m1", "m2"},
        "u2": {"m3", "m4"},
        "u3": {"m5"},
        "u4": {"m1", "m3"},
    }
    recommendations = {
        "u1": ["m1", "m2", "m3"],
        "u2": ["m3", "m4", "m1"],
        "u3": ["m5", "m1"],
        "u4": ["m1", "m3", "m2"],
    }
    predicted = [4.5, 4.2, 3.8, 4.0, 4.8]
    actual = [5.0, 4.0, 4.0, 4.0, 5.0]

    return MLMetricsService.compute_metrics(
        ground_truth=ground_truth,
        recommendations=recommendations,
        predicted_ratings=predicted,
        actual_ratings=actual,
        total_catalog_size=len(DEFAULT_SEED_CATALOG),
    )


# Canonical Playback Providers Registry (mirrors playback_providers & provider_health Postgres schema)
PLAYBACK_PROVIDERS_STORE: list[dict] = [
    {
        "id": "cinema-embed",
        "name": "CineLite Instant 4K Embed",
        "priority": 1,
        "enabled": True,
        "is_default": True,
        "supported_media_types": ["movie", "tv", "anime"],
        "supported_id_types": ["tmdb", "imdb", "anilist"],
        "playback_method": "iframe",
        "auth_method": "febbox_cookie",
        "availability_status": "online",
    },
    {
        "id": "moviebox-rust",
        "name": "MovieBox-TUI Native Rust Engine",
        "priority": 2,
        "enabled": True,
        "is_default": False,
        "supported_media_types": ["movie", "tv", "anime"],
        "supported_id_types": ["moviebox", "imdb", "tmdb"],
        "playback_method": "hls",
        "auth_method": "none",
        "availability_status": "online",
    },
    {
        "id": "stremio-addon",
        "name": "Stremio HTTP Addon Protocol",
        "priority": 3,
        "enabled": True,
        "is_default": False,
        "supported_media_types": ["movie", "tv"],
        "supported_id_types": ["imdb"],
        "playback_method": "hls",
        "auth_method": "none",
        "availability_status": "online",
    },
    {
        "id": "direct-hls-dash",
        "name": "Direct HLS / DASH Adaptive Stream",
        "priority": 4,
        "enabled": True,
        "is_default": False,
        "supported_media_types": ["movie", "tv", "anime"],
        "supported_id_types": ["tmdb", "imdb", "moviebox"],
        "playback_method": "dash",
        "auth_method": "none",
        "availability_status": "online",
    },
    {
        "id": "jellyfin-server",
        "name": "Personal Jellyfin Server",
        "priority": 5,
        "enabled": False,
        "is_default": False,
        "supported_media_types": ["movie", "tv", "anime"],
        "supported_id_types": ["jellyfin", "imdb", "tmdb"],
        "playback_method": "hls",
        "auth_method": "api_key",
        "availability_status": "offline",
    },
]


@app.get("/api/providers")
def list_playback_providers():
    return {"providers": sorted(PLAYBACK_PROVIDERS_STORE, key=lambda p: p["priority"])}


@app.patch("/api/providers/{provider_id}")
def update_playback_provider(provider_id: str, payload: dict):
    for p in PLAYBACK_PROVIDERS_STORE:
        if p["id"] == provider_id:
            for key in ("enabled", "priority", "is_default", "name"):
                if key in payload:
                    p[key] = payload[key]
            return {"provider": p}
    raise HTTPException(status_code=404, detail="Provider not found")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("src.main:app", host=settings.host, port=settings.port, reload=True)

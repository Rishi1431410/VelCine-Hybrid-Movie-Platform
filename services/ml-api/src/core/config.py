from pathlib import Path
import os
from pydantic import BaseModel


def _load_workspace_env() -> None:
    """Load monorepo root `.env` cleanly without external dependencies."""
    root_dir = Path(__file__).resolve().parents[4]
    for name in (".env", ".env.local"):
        env_path = root_dir / name
        if not env_path.exists():
            continue
        try:
            for raw_line in env_path.read_text(encoding="utf-8-sig").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                key = key.strip()
                value = value.strip().strip('"').strip("'")
                if key and not os.environ.get(key):
                    os.environ[key] = value
        except OSError:
            pass


_load_workspace_env()


class Settings(BaseModel):
    service_name: str = "velcine-ml-api"
    version: str = "0.1.0"
    port: int = 8000
    host: str = "0.0.0.0"
    embedding_dim: int = 384
    default_top_k: int = 20
    candidate_retrieval_limit: int = 200
    tmdb_configured: bool = bool(os.environ.get("TMDB_API_KEY"))

    # Hybrid weights: Score = alpha*Content + beta*Collaborative + gamma*Mood + delta*Lang - lambda*MMR
    default_alpha: float = 0.45
    default_beta: float = 0.35
    default_gamma: float = 0.15
    default_delta: float = 0.05
    default_mmr_lambda: float = 0.70


settings = Settings()

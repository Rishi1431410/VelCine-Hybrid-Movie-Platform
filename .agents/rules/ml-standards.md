---
trigger: glob
pattern: services/ml-api/**
description: VelCine ML evaluation metrics, embedding schemas, and ranking standards
---
# VelCine ML Recommendation Standards

## Vector Dimensions & Encodings
- Model: `sentence-transformers/all-MiniLM-L6-v2`
- Dimensions: 384 dimensions, L2 normalized
- Similarity Metric: Cosine similarity (`vector_cosine_ops` in PostgreSQL pgvector)

## Group Consensus Formula
`GroupScore(G, i) = 0.6 * (1 / |G|) * sum(Score(u, i)) + 0.4 * min(Score(u, i))`
- Combines Average Satisfaction with Least-Misery aggregation to prevent single-member veto situations.

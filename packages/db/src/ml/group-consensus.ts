/**
 * Watch-Party Group Consensus Recommender (Blueprint §3.2)
 * Combines Average Member Satisfaction and Least-Misery Aggregation:
 * GroupScore(G, i) = 0.6 * (1 / |G|) * ∑ Score(u, i) + 0.4 * min Score(u, i)
 * Ensures collective enjoyment while vetoing titles any single friend strongly dislikes.
 */

export interface MemberPreference {
  userId: string;
  userName: string;
  tasteVector: number[];
  dislikedGenres?: string[];
  recentWatchedIds?: string[];
}

export interface CandidateItem {
  id: string;
  title: string;
  genres: string[];
  embedding: number[];
}

export interface GroupRecommendationResult {
  id: string;
  title: string;
  groupScore: number;
  averageSatisfaction: number;
  leastMiseryScore: number;
  memberScores: Record<string, number>;
  rationale: string;
}

export class GroupConsensusEngine {
  /**
   * Computes group consensus scores across a room of 2 to 6 participants.
   */
  static computeGroupConsensus(
    members: MemberPreference[],
    candidates: CandidateItem[],
    topN = 3
  ): GroupRecommendationResult[] {
    if (members.length === 0 || candidates.length === 0) return [];

    const scoredCandidates: GroupRecommendationResult[] = [];

    for (const item of candidates) {
      const memberScores: Record<string, number> = {};
      let sumScore = 0;
      let minScore = Infinity;

      for (const member of members) {
        // Dot product / cosine similarity as user score proxy
        let userScore = this.computeCosine(member.tasteVector, item.embedding);

        // Heavy penalty if item matches user's disliked genres
        if (member.dislikedGenres && member.dislikedGenres.some(g => item.genres.includes(g))) {
          userScore *= 0.3; // 70% penalty for disliked genre
        }

        // Avoid immediately watched movies
        if (member.recentWatchedIds && member.recentWatchedIds.includes(item.id)) {
          userScore *= 0.1;
        }

        userScore = Math.max(0, Math.min(1, userScore));
        memberScores[member.userId] = parseFloat(userScore.toFixed(3));
        sumScore += userScore;

        if (userScore < minScore) {
          minScore = userScore;
        }
      }

      const avgScore = sumScore / members.length;
      // Formula: 0.6 * Average + 0.4 * LeastMisery
      const finalGroupScore = 0.6 * avgScore + 0.4 * minScore;

      // Construct explainable rationale
      const lowestMember = members.reduce((prev, curr) =>
        memberScores[curr.userId] < memberScores[prev.userId] ? curr : prev
      );
      const rationale = `${Math.round(finalGroupScore * 100)}% Room Consensus — avoids vetoes (lowest: ${lowestMember.userName} at ${Math.round(minScore * 100)}%)`;

      scoredCandidates.push({
        id: item.id,
        title: item.title,
        groupScore: parseFloat(finalGroupScore.toFixed(3)),
        averageSatisfaction: parseFloat(avgScore.toFixed(3)),
        leastMiseryScore: parseFloat(minScore.toFixed(3)),
        memberScores,
        rationale
      });
    }

    scoredCandidates.sort((a, b) => b.groupScore - a.groupScore);
    return scoredCandidates.slice(0, topN);
  }

  private static computeCosine(a: number[], b: number[]): number {
    if (a.length !== b.length || a.length === 0) return 0;
    let dot = 0;
    let nA = 0;
    let nB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      nA += a[i] * a[i];
      nB += b[i] * b[i];
    }
    if (nA === 0 || nB === 0) return 0;
    return dot / (Math.sqrt(nA) * Math.sqrt(nB));
  }
}

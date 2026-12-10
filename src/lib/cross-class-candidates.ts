import { getArtifact, getGameVoteResult } from "@/lib/db";
import type { Artifact } from "@/lib/types";

/**
 * 38차 반 사이 후보 게임 (12/11 교사 결정 "1~3반 후보 게임이 모두 떠야 재미있다").
 *
 * 37차 투표로 후보가 정해진 반(1·2·3반, 1-4 는 아직 없음)의 후보 게임을 모은다.
 * 학생 ② 「다른 반 게임 도전」과 교사 피드 승인이 같이 쓴다. 정규 반 번호로만 찾는다.
 */
export const CANDIDATE_CLASSES = ["1", "2", "3"] as const;

export interface ClassCandidate {
  artifact: Artifact;
  classKey: string;
  title: string;
  rank: number;
  joint: boolean;
}

export async function candidatesOfClasses(activityId: string, classKeys: readonly string[]): Promise<ClassCandidate[]> {
  const rows: ClassCandidate[] = [];
  for (const classKey of classKeys) {
    const result = await getGameVoteResult(activityId, classKey);
    for (const row of result?.selected ?? []) {
      const artifact = await getArtifact(activityId, row.studentId);
      if (!artifact || artifact.id !== row.artifactId) continue;
      rows.push({ artifact, classKey, title: row.title, rank: row.rank, joint: Boolean(row.joint) });
    }
  }
  return rows;
}

/** 내 반을 뺀 다른 반 후보 */
export function otherClassKeys(myClassKey: string): string[] {
  return CANDIDATE_CLASSES.filter((key) => key !== myClassKey);
}

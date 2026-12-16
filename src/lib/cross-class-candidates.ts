import { getArtifact, getGameVoteResult } from "@/lib/db";
import type { Artifact } from "@/lib/types";
import { cached } from "@/lib/ttl-cache";

/**
 * 38차 반 사이 후보 게임 (12/11 교사 결정 "1~3반 후보 게임이 모두 떠야 재미있다").
 *
 * 37차 투표로 후보가 정해진 반(1·2·3반, 1-4 는 아직 없음)의 후보 게임을 모은다.
 * 학생 ② 「다른 반 게임 도전」과 교사 피드 승인이 같이 쓴다. 정규 반 번호로만 찾는다.
 */
// 12/16 반대항전: 1-4 도 37차 투표를 마쳐 네 반 모두
export const CANDIDATE_CLASSES = ["1", "2", "3", "4"] as const;

export interface ClassCandidate {
  artifact: Artifact;
  classKey: string;
  title: string;
  rank: number;
  joint: boolean;
}

/**
 * 게임명은 지금 작품의 게임 이름 칸(titleKey, 36차 계획서 게임명과 같은 칸) 값을 쓴다.
 * 투표 결과의 title 은 37차 투표를 닫을 때 찍어 둔 옛 이름이라, 학생이 이름을 고쳐도
 * 안 바뀐다. 칸이 비었을 때만 그 옛 이름으로 메운다.
 */
export function candidatesOfClasses(
  activityId: string,
  classKeys: readonly string[],
  titleKey = "gu36_title",
): Promise<ClassCandidate[]> {
  // 12/16 반대항전 부하: 학생 순위판·게임 창·갤러리·교사 패널이 모두 이걸 부른다. 30초 공유 캐시
  return cached(`candidates:${activityId}:${classKeys.join(",")}:${titleKey}`, 30_000, () =>
    loadCandidates(activityId, classKeys, titleKey),
  );
}

async function loadCandidates(activityId: string, classKeys: readonly string[], titleKey: string): Promise<ClassCandidate[]> {
  // 반마다·게임마다 한 줄씩 기다리던 것(26번 차례 읽기)을 한꺼번에 읽는다. 차례는 그대로
  const results = await Promise.all(classKeys.map((classKey) => getGameVoteResult(activityId, classKey)));
  const perClass = await Promise.all(
    classKeys.map(async (classKey, index) => {
      // excluded(목록에서 뺀 대표 게임)는 건너뛴다
      const selected = (results[index]?.selected ?? []).filter((item) => !item.excluded);
      const artifacts = await Promise.all(selected.map((row) => getArtifact(activityId, row.studentId)));
      return selected.flatMap((row, i): ClassCandidate[] => {
        const artifact = artifacts[i];
        if (!artifact || artifact.id !== row.artifactId) return [];
        const live = (artifact.answers?.[titleKey] ?? "").trim().slice(0, 60);
        return [{ artifact, classKey, title: live || row.title, rank: row.rank, joint: Boolean(row.joint) }];
      });
    }),
  );
  return perClass.flat();
}

/** 내 반을 뺀 다른 반 후보 */
export function otherClassKeys(myClassKey: string): string[] {
  return CANDIDATE_CLASSES.filter((key) => key !== myClassKey);
}

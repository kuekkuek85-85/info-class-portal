import { listSessionArtifacts } from "@/lib/db";
import { isVisible, publicIdOf } from "@/lib/gallery";
import { DEFAULT_GAME_VOTE, gameLabel, gameNumbers } from "@/lib/game-vote";
import type { Artifact, ClassSession, GameVoteConfig } from "@/lib/types";

/** 차시 계획의 투표 설정 + 기본값. 투표 칸이 없는 차시면 null */
export function voteConfigOf(session: ClassSession): GameVoteConfig | null {
  const config = session.activity?.gameVote;
  if (!config?.htmlKey) return null;
  return { ...DEFAULT_GAME_VOTE, ...config };
}

export type ClassGame = { artifact: Artifact; publicId: string; number: number; title: string };

/**
 * 우리 반 투표 대상 게임 - 게임 코드(htmlKey)를 낸, 숨기지 않은 작품.
 * 감상 카드의 「게임 N」과 같은 번호를 쓰도록 감상 라우트도 이것을 부른다.
 */
export async function classGames(session: ClassSession, activityId: string, config: GameVoteConfig): Promise<ClassGame[]> {
  const rows = (await listSessionArtifacts(session, activityId))
    .filter(isVisible)
    .filter((row) => (row.answers?.[config.htmlKey] ?? "").trim());
  const withIds = rows.map((artifact) => ({ artifact, publicId: publicIdOf(artifact.id) }));
  const numbers = gameNumbers(withIds.map((row) => row.publicId));
  return withIds.map(({ artifact, publicId }) => {
    const number = numbers.get(publicId) ?? 0;
    const title = gameLabel(config.titleKey ? artifact.answers?.[config.titleKey] : "", number).slice(0, 60);
    return { artifact, publicId, number, title };
  });
}

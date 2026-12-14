import { listSessionArtifacts } from "@/lib/db";
import { isVisible, publicIdOf } from "@/lib/gallery";
import { currentGameHtml } from "@/lib/html-sandbox";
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
  // 바이브 코딩으로 새 코드를 받고 「가져오기」를 안 누른 학생도 최신 AI 코드가 보이게 (12/14 1-4 37차 긴급).
  // 저장된 값은 건드리지 않고, 보여 줄 때만 바꾼 사본을 쓴다
  const vibeKey = session.activity?.worksheet?.find((q) => q.key === config.htmlKey)?.htmlFromVibeKey;
  const rows = (await listSessionArtifacts(session, activityId))
    .filter(isVisible)
    .map((row) => {
      if (!vibeKey) return row;
      const html = currentGameHtml(row.answers?.[config.htmlKey], row.answers?.[vibeKey]);
      return html === (row.answers?.[config.htmlKey] ?? "") ? row : { ...row, answers: { ...row.answers, [config.htmlKey]: html } };
    })
    .filter((row) => (row.answers?.[config.htmlKey] ?? "").trim());
  const withIds = rows.map((artifact) => ({ artifact, publicId: publicIdOf(artifact.id) }));
  const numbers = gameNumbers(withIds.map((row) => row.publicId));
  return withIds.map(({ artifact, publicId }) => {
    const number = numbers.get(publicId) ?? 0;
    const title = gameLabel(config.titleKey ? artifact.answers?.[config.titleKey] : "", number).slice(0, 60);
    return { artifact, publicId, number, title };
  });
}

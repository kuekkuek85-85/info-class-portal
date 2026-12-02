/**
 * 게임 모음(/games) 게임별 피드백 댓글 - 목록·검사 규칙 (서버·화면 공용, Firestore 없음).
 *
 * 게임 id 는 고정 키다. 이름(label)이 바뀌어도 댓글은 id 로 이어진다.
 */

export interface GameEntry {
  id: string;
  label: string;
  url: string;
}

export const GAMES: GameEntry[] = [
  { id: "uno", label: "UNO", url: "https://uno-game-gilt.vercel.app/" },
  { id: "dodge-poop", label: "똥피하기", url: "https://dodge-poop-game.vercel.app/" },
  { id: "tetris", label: "테트리스", url: "https://tetris-game-seven-nu.vercel.app/" },
  { id: "2048", label: "2048", url: "https://2048-game-gilt-kappa.vercel.app/" },
  { id: "hanoi", label: "하노이탑", url: "https://hanoi-tower-game-rosy.vercel.app/" },
  { id: "minesweeper", label: "지뢰찾기", url: "https://mine-sweeper-game-seven.vercel.app/home" },
  { id: "euler-path", label: "한붓그리기", url: "https://euler-path-game.vercel.app/" },
  { id: "four-color", label: "4색 지도 칠하기", url: "https://four-color-map-game-two.vercel.app/" },
  { id: "endless-stairs", label: "끝없는 계단", url: "https://endless-stairs-game.vercel.app/" },
  { id: "snake", label: "스네이크", url: "https://snake-game-iota-puce.vercel.app/" },
  { id: "fruit-box", label: "과일 상자", url: "https://fruit-box-game-delta.vercel.app/" },
];

export const GAME_IDS = new Set(GAMES.map((g) => g.id));

/** 댓글 한 개 최대 글자 수 */
export const FEEDBACK_MAX = 300;
/** 한 학생이 한 게임에 남길 수 있는 댓글 수 (도배 방지) */
export const FEEDBACK_PER_GAME = 5;

export interface GameFeedback {
  id: string;
  gameId: string;
  studentId: string;
  text: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * 댓글 글을 다듬고 검사한다. 앞뒤 공백을 떼고, 빈 줄이 셋 이상 이어지면 둘로 줄인다.
 * 통과하면 { text }, 아니면 { error } (학생에게 그대로 보여 줄 문장).
 */
export function cleanFeedback(raw: unknown): { text: string } | { error: string } {
  const text = String(raw ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) return { error: "내용을 적어 주세요." };
  if ([...text].length > FEEDBACK_MAX) return { error: `${FEEDBACK_MAX}자까지 쓸 수 있어요.` };
  return { text };
}

/** 이 댓글을 고치거나 지울 수 있는가. 학생은 자기 것만, 교사는 아무거나(지우기만) */
export function canEdit(comment: Pick<GameFeedback, "studentId">, who: { studentId?: string | null }): boolean {
  return Boolean(who.studentId) && comment.studentId === who.studentId;
}

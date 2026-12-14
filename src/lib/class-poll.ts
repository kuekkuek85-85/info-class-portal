/**
 * 반 전체 밸런스 투표(class_poll) - 순수 계산. 서버·클라이언트·테스트가 함께 쓴다.
 *
 * 흐름(교사 주도, 문제 하나씩):
 *   first  - 1차 선택 + 이유 한 줄(필수). 아직 친구 답은 안 보인다.
 *   shown  - 교사가 공개하면 1차 분포(익명)와 선택지별 이유가 보이고, 최종 선택 + 바꾼/유지한 이유를 낸다.
 *   result - 교사가 결과를 공개하면 1차 vs 최종 분포, 생각을 바꾼 수, (있으면) 정답률 변화나 윈윈 점수.
 *
 * 이름·학번은 학생 화면에 절대 나가지 않는다. 이유는 숨김(교사)·위기 신호(자동)를 뺀 것만, 순서는
 * 제출 순서를 알 수 없게 고정 섞기로 보낸다.
 */

export type PollStage = "first" | "shown" | "result";

export interface PollItem {
  /** 문제(상황) 문장 */
  q: string;
  /** 보기 2~4개 */
  choices: string[];
  /** 정답 보기 번호(0부터). 있으면 집단지성 퀴즈처럼 정답률 변화를 보여 준다 */
  answer?: number;
  /** 협력 보기 번호(0부터). 있으면 윈윈 게임 점수(공동 통 규칙)를 보여 준다 */
  coop?: number;
}

export interface PollVote {
  first?: number;
  firstReason?: string;
  final?: number;
  finalReason?: string;
  /** 위기 신호가 걸린 이유 - 글은 저장하지 않고 표시만 */
  crisis?: boolean;
}

export type PollRound = "first" | "final";

export const REASON_MAX = 60;

/** 이유 한 줄 정리: 줄바꿈·연속 공백을 하나로, 앞뒤 공백 제거, 최대 REASON_MAX 글자 */
export function cleanReason(text: unknown): string {
  if (typeof text !== "string") return "";
  return Array.from(text.replace(/\s+/g, " ").trim()).slice(0, REASON_MAX).join("");
}

/** 보기별 표 수 */
export function tallyPoll(votes: Record<string, PollVote>, round: PollRound, choiceCount: number): number[] {
  const counts = Array.from({ length: choiceCount }, () => 0);
  for (const v of Object.values(votes)) {
    const c = round === "first" ? v.first : v.final;
    if (typeof c === "number" && c >= 0 && c < choiceCount) counts[c] += 1;
  }
  return counts;
}

/** 1차와 최종을 모두 낸 사람 중 생각을 바꾼 수 / 유지한 수 */
export function pollMoves(votes: Record<string, PollVote>): { changed: number; kept: number } {
  let changed = 0;
  let kept = 0;
  for (const v of Object.values(votes)) {
    if (typeof v.first !== "number" || typeof v.final !== "number") continue;
    if (v.first === v.final) kept += 1;
    else changed += 1;
  }
  return { changed, kept };
}

/** 정답률(%) - 낸 사람이 없으면 0 */
export function correctRate(counts: number[], answer: number): number {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  return Math.round(((counts[answer] ?? 0) / total) * 100);
}

/**
 * 윈윈 게임 점수(공동 통 규칙). 협력하면 내 코인 1개를 반 통에 넣고, 통은 2배가 되어 모두에게
 * 똑같이 나눈다. 경쟁하면 코인을 내가 갖는다.
 *   협력한 사람 = 2C/N, 경쟁한 사람 = 1 + 2C/N, 반 전체 = N + C (모두 협력하면 2N)
 */
export function winwinScore(counts: number[], coop: number): {
  total: number;
  coopCount: number;
  classScore: number;
  classMax: number;
  coopEach: number;
  competeEach: number;
} {
  const total = counts.reduce((a, b) => a + b, 0);
  const coopCount = counts[coop] ?? 0;
  const share = total > 0 ? (2 * coopCount) / total : 0;
  const round1 = (n: number) => Math.round(n * 10) / 10;
  return {
    total,
    coopCount,
    classScore: total + coopCount,
    classMax: total * 2,
    coopEach: round1(share),
    competeEach: round1(1 + share),
  };
}

/** 문자열 해시(FNV-1a) - 고정 섞기용 */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * 공개할 이유를 보기별로 묶는다. 숨김·위기 신호·빈 이유는 뺀다. 순서는 seed 로 고정 섞기
 * (폴링할 때마다 뒤섞이지 않고, 제출 순서로 누가 썼는지 짐작하지 못하게).
 */
export function publicReasons(
  votes: Record<string, PollVote>,
  round: PollRound,
  choiceCount: number,
  hidden: Record<string, boolean>,
  seed: string,
): string[][] {
  const groups: { text: string; order: number }[][] = Array.from({ length: choiceCount }, () => []);
  for (const [sid, v] of Object.entries(votes)) {
    if (v.crisis) continue;
    const choice = round === "first" ? v.first : v.final;
    const text = round === "first" ? v.firstReason : v.finalReason;
    if (typeof choice !== "number" || choice < 0 || choice >= choiceCount) continue;
    if (!text || hidden[`${sid}_${round}`]) continue;
    groups[choice].push({ text, order: hash(`${seed}:${sid}:${round}`) });
  }
  return groups.map((g) => g.sort((a, b) => a.order - b.order).map((r) => r.text));
}

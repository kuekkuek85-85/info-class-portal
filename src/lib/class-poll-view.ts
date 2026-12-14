import {
  correctRate,
  pollMoves,
  publicReasons,
  tallyPoll,
  winwinScore,
  type PollItem,
  type PollStage,
  type PollVote,
} from "./class-poll";

/**
 * 학생·교사가 함께 보는 공개 화면 데이터(이름·학번 없음). 단계에 맞춰서만 연다:
 *   first  - 문제와 제출 수만
 *   shown  - + 1차 분포·1차 이유
 *   result - + 최종 분포·최종 이유·바꾼 수·정답률/윈윈 점수(정답은 이때만)
 */
export interface PollPublicView {
  started: true;
  index: number;
  count: number;
  stage: PollStage;
  item: { q: string; choices: string[] };
  mode: "quiz" | "winwin" | "plain";
  submittedFirst: number;
  submittedFinal: number;
  firstCounts?: number[];
  firstReasons?: string[][];
  finalCounts?: number[];
  finalReasons?: string[][];
  changed?: number;
  kept?: number;
  answer?: number;
  firstRate?: number;
  finalRate?: number;
  winwinFirst?: ReturnType<typeof winwinScore>;
  winwinFinal?: ReturnType<typeof winwinScore>;
}

export function buildPollView(input: {
  items: PollItem[];
  index: number;
  stage: PollStage;
  votes: Record<string, PollVote>;
  hidden: Record<string, boolean>;
  seed: string;
}): PollPublicView {
  const item = input.items[input.index];
  const n = item.choices.length;
  const votes = input.votes;
  const mode = typeof item.answer === "number" ? "quiz" : typeof item.coop === "number" ? "winwin" : "plain";
  const view: PollPublicView = {
    started: true,
    index: input.index,
    count: input.items.length,
    stage: input.stage,
    item: { q: item.q, choices: item.choices },
    mode,
    submittedFirst: Object.values(votes).filter((v) => typeof v.first === "number").length,
    submittedFinal: Object.values(votes).filter((v) => typeof v.final === "number").length,
  };
  if (input.stage === "shown" || input.stage === "result") {
    view.firstCounts = tallyPoll(votes, "first", n);
    view.firstReasons = publicReasons(votes, "first", n, input.hidden, input.seed);
  }
  if (input.stage === "result") {
    view.finalCounts = tallyPoll(votes, "final", n);
    view.finalReasons = publicReasons(votes, "final", n, input.hidden, input.seed);
    Object.assign(view, pollMoves(votes));
    if (typeof item.answer === "number") {
      view.answer = item.answer;
      view.firstRate = correctRate(view.firstCounts ?? [], item.answer);
      view.finalRate = correctRate(view.finalCounts, item.answer);
    }
    if (typeof item.coop === "number") {
      view.winwinFirst = winwinScore(view.firstCounts ?? [], item.coop);
      view.winwinFinal = winwinScore(view.finalCounts, item.coop);
    }
  }
  return view;
}

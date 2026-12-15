import { test } from "node:test";
import assert from "node:assert/strict";

import { cleanReason, correctRate, pollMoves, rankAwards, publicReasons, tallyPoll, winwinScore, type PollVote } from "./class-poll.ts";

const votes: Record<string, PollVote> = {
  a: { first: 0, firstReason: "다 같이 좋으니까", final: 0, finalReason: "그대로" },
  b: { first: 1, firstReason: "내가 이득", final: 0, finalReason: "친구 말 보고 바꿈" },
  c: { first: 1, firstReason: "숨길 말", final: 1 },
  d: { first: 0, crisis: true },
};

test("보기별 표 수와 바꾼 수", () => {
  assert.deepEqual(tallyPoll(votes, "first", 2), [2, 2]);
  assert.deepEqual(tallyPoll(votes, "final", 2), [2, 1]);
  assert.deepEqual(pollMoves(votes), { changed: 1, kept: 2 });
});

test("정답률", () => {
  assert.equal(correctRate([2, 2], 0), 50);
  assert.equal(correctRate([0, 0], 0), 0);
});

test("윈윈 점수: 모두 협력하면 반 전체 최대", () => {
  assert.deepEqual(winwinScore([4, 0], 0), { total: 4, coopCount: 4, classScore: 8, classMax: 8, coopEach: 2, competeEach: 3 });
  const mixed = winwinScore([2, 2], 0);
  assert.equal(mixed.classScore, 6);
  assert.equal(mixed.competeEach - mixed.coopEach, 1);
});

test("공개 이유: 숨김·위기 신호·빈 칸은 빠지고 이름(학번)은 없다", () => {
  const groups = publicReasons(votes, "first", 2, { c_first: true }, "s1");
  assert.deepEqual(groups[0], ["다 같이 좋으니까"]);
  assert.deepEqual(groups[1], ["내가 이득"]);
  // 같은 seed 면 순서가 같다(폴링마다 안 뒤섞임)
  assert.deepEqual(publicReasons(votes, "first", 2, {}, "s1"), publicReasons(votes, "first", 2, {}, "s1"));
});

test("시상 순위: 참여 수 > 정답 수 > 바꿔서 맞힌 수 > 이유 수, 교사·테스트 제외, 정답 없는 문제 제외", () => {
  const items = [
    { q: "1", choices: ["a", "b"], answer: 0 },
    { q: "의견", choices: ["a", "b"] },
    { q: "3", choices: ["a", "b"], answer: 1 },
  ];
  const v = {
    "0": {
      s1: { first: 0, firstReason: "x", final: 0 },
      s2: { first: 1, firstReason: "x", final: 0, finalReason: "y" },
      s3: { first: 1 },
      t90: { first: 0, final: 0 },
    },
    "1": { s3: { first: 0, final: 0 }, s1: { first: 1 } },
    "2": {
      s1: { first: 1, firstReason: "x" },
      s2: { first: 1, final: 1 },
      s3: { first: 1 },
      t90: { first: 1 },
    },
  };
  const rows = rankAwards(items, v, (sid) => sid.startsWith("t"), () => 0.5);
  // s3 는 최종 답을 한 번도 안 내서 후보에서 빠진다. 참여 수(s2=2, s1=1)가 먼저다.
  assert.deepEqual(rows.map((r) => r.studentId), ["s2", "s1"]);
  assert.deepEqual([rows[0].joined, rows[0].correct, rows[0].switched, rows[0].reasons], [2, 2, 1, 1]);
  assert.deepEqual([rows[1].joined, rows[1].correct, rows[1].switched], [1, 1, 0]);
  assert.equal(rows.some((r) => r.tie), false);});

test("이유 정리: 한 줄·60자", () => {
  assert.equal(cleanReason("  가\n\n나  "), "가 나");
  assert.equal(Array.from(cleanReason("가".repeat(100))).length, 60);
  assert.equal(cleanReason(3), "");
});

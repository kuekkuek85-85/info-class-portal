import { test } from "node:test";
import assert from "node:assert/strict";

import { CONTEST_HOOKS, contestAnswers, withContestHook } from "./contest-hooks.ts";
import { isTeacherSeat, rankClasses, seatClass } from "./class-rank.ts";

test("30번은 교사 임시 좌석, 반은 학번 가운데 두 자리", () => {
  assert.equal(isTeacherSeat("10430"), true);
  assert.equal(isTeacherSeat("10130"), true);
  assert.equal(isTeacherSeat("10431"), false);
  assert.equal(isTeacherSeat("10490"), false);
  assert.equal(seatClass("10430"), 4);
  assert.equal(seatClass("10230"), 2);
});

const GAME = "<html><body><canvas></canvas></body></html>";

test("편집 없는 게임은 그대로, 답 객체도 그대로", () => {
  const answers = { gu36_html: GAME, gu36_title: "x" };
  assert.equal(withContestHook("game-upgrade__99999", GAME), GAME);
  assert.equal(contestAnswers("game-upgrade__99999", answers), answers);
});

test("watch 게임은 </body> 앞에 점수 감시와 휴대폰 스크립트가 붙고, 원본 객체는 안 바뀐다", () => {
  const answers = { gu36_html: GAME, gu36_title: "x" };
  const out = contestAnswers("game-upgrade__10409", answers);
  assert.notEqual(out, answers);
  assert.equal(answers.gu36_html, GAME);
  assert.ok(out.gu36_html.endsWith("</body></html>"));
  assert.ok(out.gu36_html.includes('type:"game-score"'));
  assert.ok(out.gu36_html.includes("gameState === 'GAMEOVER'"));
  assert.ok(out.gu36_html.includes("반대항전 터치 버튼"));
  assert.equal(out.gu36_title, "x");
});

test("native 게임은 점수 감시를 붙이지 않는다 (두 번 보내지 않게)", () => {
  const out = withContestHook("game-upgrade__10423", GAME);
  assert.ok(!out.includes('type:"game-score"'));
  assert.ok(out.includes("반대항전 휴대폰"));
});

test("</body> 가 없으면 맨 끝에 붙인다", () => {
  const out = withContestHook("game-upgrade__10416", "<canvas></canvas>");
  assert.ok(out.startsWith("<canvas></canvas><style>"));
});

test("모든 편집은 휴대폰 판단 글이 있다", () => {
  for (const [id, hook] of Object.entries(CONTEST_HOOKS)) {
    assert.ok(hook.phone.length > 0, id);
    assert.ok(hook.title.length > 0, id);
  }
});

test("반별 순위: 게임마다 반 최고 기록 순위를 4-3-2-1 점으로, 만든 학생 기록은 뺀다", () => {
  const games = [
    { artifactId: "a", ownerId: "10101" },
    { artifactId: "b", ownerId: "10201" },
  ];
  const records = [
    { artifactId: "a", authorId: "10101", score: 999, classNo: 1 }, // 만든 학생 - 뺀다
    { artifactId: "a", authorId: "10102", score: 10, classNo: 1 },
    { artifactId: "a", authorId: "10202", score: 30, classNo: 2 },
    { artifactId: "a", authorId: "10302", score: 30, classNo: 3 }, // 2반과 동점
    { artifactId: "b", authorId: "10402", score: 5, classNo: 4 },
    { artifactId: "b", authorId: "10103", score: 1, classNo: 1 },
  ];
  const rows = rankClasses(games, records);
  const by = Object.fromEntries(rows.map((r) => [r.classNo, r]));
  assert.equal(by[2].points, 4);
  assert.equal(by[3].points, 4);
  assert.equal(by[1].points, 3 + 3);
  assert.equal(by[4].points, 4);
  assert.equal(rows[0].classNo, 1);
  assert.equal(by[1].games, 2);
});

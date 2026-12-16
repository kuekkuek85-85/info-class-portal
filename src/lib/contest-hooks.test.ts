import { test } from "node:test";
import assert from "node:assert/strict";

import { CONTEST_HOOKS, buttonsScript, contestAnswers, withContestHook } from "./contest-hooks.ts";
import { AWARD_PLACES, compareRecords, isTeacherSeat, placeRecords, personalPoints, rankClasses, rankInGame, seatClass, withPlaces } from "./class-rank.ts";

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

test("개인점수: 게임마다 순위 10-9-...-1 점, 동점 같은 순위, 만든 학생 제외. 학급 총합 = 개인점수 합", () => {
  const games = [
    { artifactId: "a", ownerId: "10101" },
    { artifactId: "b", ownerId: "10201" },
  ];
  const records = [
    { artifactId: "a", authorId: "10101", score: 999, classNo: 1 }, // 만든 학생 - 뺀다
    { artifactId: "a", authorId: "10102", score: 10, classNo: 1 }, // 3등 8점
    { artifactId: "a", authorId: "10202", score: 30, classNo: 2 }, // 공동 1등 10점
    { artifactId: "a", authorId: "10302", score: 30, classNo: 3 }, // 공동 1등 10점
    { artifactId: "b", authorId: "10402", score: 5, classNo: 4 }, // 1등 10점
    { artifactId: "b", authorId: "10102", score: 1, classNo: 1 }, // 2등 9점
  ];
  const personal = personalPoints(games, records);
  const by = Object.fromEntries(personal.map((r) => [r.authorId, r]));
  assert.equal(by["10101"], undefined);
  assert.equal(by["10102"].points, 8 + 9);
  assert.equal(by["10202"].points, 10);
  assert.equal(by["10302"].points, 10);
  const places = withPlaces(personal);
  assert.deepEqual(places.map((r) => [r.authorId, r.place]), [["10102", 1], ["10202", 2], ["10302", 2], ["10402", 2]]);
  const classes = Object.fromEntries(rankClasses(games, records).map((r) => [r.classNo, r]));
  assert.equal(classes[1].points, 17);
  assert.equal(classes[2].points, 10);
  assert.equal(classes[2].firsts, 1);
  assert.equal(classes[4].firsts, 1);
});

test("11등부터는 0점", () => {
  const games = [{ artifactId: "a", ownerId: "x" }];
  const records = Array.from({ length: 12 }, (_, i) => ({ artifactId: "a", authorId: `1010${i}`, score: 100 - i, classNo: 1 }));
  const personal = personalPoints(games, records);
  assert.equal(personal.find((r) => r.authorId === "10109")?.points, 1);
  assert.equal(personal.find((r) => r.authorId === "101010")?.points, 0);
});
test("게임별 시상: 3등까지, 동점은 함께 (만든 학생 제외)", () => {
  const game = { artifactId: "a", ownerId: "10101" };
  const records = [
    { artifactId: "a", authorId: "10101", score: 99, classNo: 1 },
    { artifactId: "a", authorId: "10102", score: 50, classNo: 1 },
    { artifactId: "a", authorId: "10202", score: 40, classNo: 2 },
    { artifactId: "a", authorId: "10302", score: 40, classNo: 3 },
    { artifactId: "a", authorId: "10402", score: 30, classNo: 4 },
  ];
  const winners = rankInGame(game, records).filter((x) => x.rank <= AWARD_PLACES);
  assert.deepEqual(winners.map((x) => [x.record.authorId, x.rank]), [["10102", 1], ["10202", 2], ["10302", 2]]);
});

test("동점 가르기: 점수 > 먼저 낸 사람 > 판수 적은 사람 > 공동", () => {
  const g = { artifactId: "g", ownerId: "10101" };
  const r = (authorId: string, score: number, at?: number, plays?: number) => ({ artifactId: "g", authorId, score, classNo: 1, at, plays });
  // 점수가 다르면 점수
  assert.ok(compareRecords(r("a", 10, 500), r("b", 9, 100)) < 0);
  // 같은 점수면 먼저 낸 사람이 앞
  const early = rankInGame(g, [r("10102", 7, 200, 9), r("10103", 7, 100, 9)]);
  assert.deepEqual(early.map((x) => [x.record.authorId, x.rank]), [["10103", 1], ["10102", 2]]);
  // 시각까지 같으면 판수 적은 사람
  const fewer = rankInGame(g, [r("10102", 7, 100, 5), r("10103", 7, 100, 2)]);
  assert.deepEqual(fewer.map((x) => [x.record.authorId, x.rank]), [["10103", 1], ["10102", 2]]);
  // 판수 기록이 한쪽이라도 없으면 판수 비교 생략 -> 공동
  const noPlays = rankInGame(g, [r("10102", 7, 100), r("10103", 7, 100, 2)]);
  assert.deepEqual(noPlays.map((x) => x.rank), [1, 1]);
  // 다 같으면 공동 순위, 다음은 건너뛴다 (1,1,3)
  assert.deepEqual(placeRecords([r("x", 5, 1, 1), r("y", 5, 1, 1), r("z", 4, 1, 1)]).map((x) => x.rank), [1, 1, 3]);
  // 만든 학생은 여전히 빠진다
  assert.equal(rankInGame(g, [r("10101", 99, 1, 1)]).length, 0);
});

test("동점 가르기는 개인점수에도 들어간다 (먼저 낸 사람 10점, 다음 9점)", () => {
  const games = [{ artifactId: "g", ownerId: "10101" }];
  const rows = personalPoints(games, [
    { artifactId: "g", authorId: "10201", score: 30, classNo: 2, at: 300 },
    { artifactId: "g", authorId: "10301", score: 30, classNo: 3, at: 100 },
  ]);
  assert.deepEqual(rows.map((x) => [x.authorId, x.points]), [["10301", 10], ["10201", 9]]);
});

test("30번(선생님) 기록은 개인점수·학급 총합에서 빠지고, 학생끼리만 등수를 매긴다", () => {
  const games = [{ artifactId: "g", ownerId: "10101" }];
  const records = [
    { artifactId: "g", authorId: "10430", score: 999, classNo: 4, at: 1 }, // 선생님 - 빠진다
    { artifactId: "g", authorId: "10201", score: 50, classNo: 2, at: 2 }, // 학생 1등 10점
    { artifactId: "g", authorId: "10402", score: 40, classNo: 4, at: 3 }, // 학생 2등 9점
  ];
  const by = Object.fromEntries(personalPoints(games, records).map((r) => [r.authorId, r.points]));
  assert.equal(by["10430"], undefined);
  assert.equal(by["10201"], 10);
  assert.equal(by["10402"], 9);
  const classes = Object.fromEntries(rankClasses(games, records).map((r) => [r.classNo, r]));
  assert.equal(classes[4].points, 9);
  assert.equal(classes[4].firsts, 0);
  assert.equal(classes[2].firsts, 1);
  // 게임별 순위(TOP5)에는 그대로 남는다
  assert.equal(rankInGame(games[0], records)[0].record.authorId, "10430");
});

test("여러 키 버튼(덩크)은 누를 때 차례로, 뗄 때 거꾸로 보내고, 게임 전용 화면 맞춤은 터치 화면에서만", () => {
  const script = buttonsScript([["덩크", "Shift+d+w", "ShiftLeft+KeyD+KeyW"]]);
  assert.match(script, /\["덩크",\[\["Shift","ShiftLeft",16\],\["d","KeyD",68\],\["w","KeyW",87\]\]\]/);
  assert.match(script, /slice\(\)\.reverse\(\)/);
  const html = withContestHook("game-upgrade__10201", "<html><body>x</body></html>");
  assert.match(html, /@media \(pointer: coarse\), \(hover: none\)\{body\{padding:8px!important\}/);
  // 10226 은 레벨 카드를 눌러 고른다 (레벨1 버튼 없음)
  assert.ok(!CONTEST_HOOKS["game-upgrade__10226"].mobile.buttons?.some(([label]) => label === "레벨1"));
});
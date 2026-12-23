import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { cleanScore, isRankedSeat, orderForStudent, roundStandings, toRecords } from "./contest-round.ts";
import { ROUND_HOOKS, withRoundHook } from "./contest-round-hooks.ts";
import { CONTEST_HOOKS } from "./contest-hooks.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("점수: 0 이하·숫자 아님은 받지 않고, 소수는 버림", () => {
  assert.equal(cleanScore(0), null);
  assert.equal(cleanScore(-5), null);
  assert.equal(cleanScore("12"), null);
  assert.equal(cleanScore(Number.NaN), null);
  assert.equal(cleanScore(12.9), 12);
  assert.equal(cleanScore(5e12), 1_000_000_000);
});

test("자리: 1~29번과 30번은 넣고 90번 이상·다른 학년은 뺀다", () => {
  assert.equal(isRankedSeat("10101"), true);
  assert.equal(isRankedSeat("10430"), true);
  assert.equal(isRankedSeat("10195"), false);
  assert.equal(isRankedSeat("10501"), false);
  assert.equal(isRankedSeat("20101"), false);
});

test("만점 게임: 만점은 인원과 관계없이 모두 공동 1등 10점, 아래는 그 다음 순위", () => {
  const games = [{ artifactId: "game-upgrade__10319", ownerId: "10319" }];
  const rows = [
    ...Array.from({ length: 12 }, (_, i) => ({
      artifactId: "game-upgrade__10319", studentId: `102${String(i + 1).padStart(2, "0")}`, classNo: 2, best: 100, at: 12 - i, plays: i + 1,
    })),
    { artifactId: "game-upgrade__10319", studentId: "10401", classNo: 4, best: 90, at: 1, plays: 1 },
  ];
  const ranked = roundStandings(games, toRecords(rows)).games[0].ranked;
  assert.equal(ranked.filter((x) => x.rank === 1 && x.points === 10).length, 12);
  assert.deepEqual(ranked.at(-1)!.rank, 13);
  assert.equal(roundStandings(games, toRecords(rows)).classes.find((c) => c.classNo === 2)!.points, 120);
});

test("순위: 1차와 같다 - 게임마다 1~10등 10~1점, 만든 학생·30번 제외, 반 총합", () => {
  const games = [
    { artifactId: "A", ownerId: "10101" },
    { artifactId: "B", ownerId: "10201" },
  ];
  const rows = [
    { artifactId: "A", studentId: "10101", classNo: 1, best: 999, at: 1, plays: 1 }, // 만든 학생 - 빠짐
    { artifactId: "A", studentId: "10202", classNo: 2, best: 50, at: 2, plays: 1 },
    { artifactId: "A", studentId: "10303", classNo: 3, best: 50, at: 1, plays: 3 }, // 먼저 냄 - 1등
    { artifactId: "A", studentId: "10130", classNo: 1, best: 9999, at: 1, plays: 1 }, // 선생님 - 빠짐
    { artifactId: "B", studentId: "10202", classNo: 2, best: 7, at: 5, plays: 1 },
    { artifactId: "B", studentId: "10195", classNo: 1, best: 100, at: 5, plays: 1 }, // 시험 자리 - 빠짐
  ];
  const s = roundStandings(games, toRecords(rows));
  const a = s.games.find((g) => g.artifactId === "A")!.ranked;
  assert.deepEqual(
    a.map((x) => [x.record.authorId, x.rank, x.points]),
    [
      ["10303", 1, 10],
      ["10202", 2, 9],
    ],
  );
  assert.deepEqual(
    s.personal.map((p) => [p.authorId, p.points, p.place]),
    [
      ["10202", 19, 1],
      ["10303", 10, 2],
    ],
  );
  assert.equal(s.classes[0].classNo, 2);
  assert.equal(s.classes[0].points, 19);
  assert.equal(s.classes.find((c) => c.classNo === 1)!.points, 0);
});

test("차례: 안 해 본 게임이 위, 학생마다 다르다", () => {
  const games = ["a", "b", "c", "d", "e", "f"].map((artifactId) => ({ artifactId }));
  const one = orderForStudent(games, "10101", new Set(["a", "b"]));
  assert.deepEqual(one.slice(-2).map((g) => g.artifactId).sort(), ["a", "b"]);
  const two = orderForStudent(games, "10102", new Set());
  assert.notDeepEqual(
    one.filter((g) => !["a", "b"].includes(g.artifactId)).map((g) => g.artifactId),
    two.filter((g) => !["a", "b"].includes(g.artifactId)).map((g) => g.artifactId),
  );
});

test("12/23 게임 21편 모두 교사 편집이 있고, 1차 대표 게임 편집과 겹치지 않는다", () => {
  const seed = read("../../scripts/seed-lesson42.ts");
  const top21 = seed.slice(seed.indexOf("top21:"), seed.indexOf("votes29:"));
  const ids = [...top21.matchAll(/\b(10\d{3})(?=[,)])/g)].map((m) => `game-upgrade__${m[1]}`);
  assert.equal(ids.length, 21);
  for (const id of ids) {
    assert.ok(ROUND_HOOKS[id], id);
    assert.equal(CONTEST_HOOKS[id], undefined, id);
  }
});

test("교사 편집은 사본에만 붙고, 점수 감시는 game-score 를 보낸다", () => {
  const html = "<html><body><script>let score=0;let gameState='START';</script></body></html>";
  const out = withRoundHook("game-upgrade__10223", html);
  assert.ok(out.startsWith("<html><body><script>let score=0;"));
  assert.ok(out.includes('type:"game-score"'));
  assert.ok(out.endsWith("</body></html>"));
  assert.equal(withRoundHook("game-upgrade__99999", html), html);
  // 원래 점수를 보내는 게임은 감시를 덧붙이지 않는다 (두 번 보내지 않게)
  assert.ok(!withRoundHook("game-upgrade__10109", html).includes('type:"game-score"'));
});

test("1차 반대항전 기록·투표·학생 작품에 쓰지 않는다", () => {
  const store = read("./contest-round-store.ts");
  const used = new Set([...store.matchAll(/COLLECTIONS\.(\w+)/g)].map((m) => m[1]));
  assert.deepEqual([...used], ["contestRoundScores"]);
  for (const path of ["./contest-round-store.ts", "../app/api/student/contest-round/route.ts", "../app/api/teacher/contest-round/route.ts"]) {
    const source = read(path);
    assert.equal(/recordPracticeBest|upsertFeedback|markPlayed|saveArtifact|upsertArtifact|COLLECTIONS\.artifactFeedbacks|saveExplorePicks/.test(source), false, path);
  }
  assert.ok(read("./db.ts").includes('contestRoundScores: "contestRoundScores"'));
});

test("학생 API 응답에 만든 사람·작품 ID·학번을 싣지 않는다", () => {
  const source = read("../app/api/student/contest-round/route.ts");
  const response = source.slice(source.indexOf("return ok({"), source.indexOf("export async function POST"));
  assert.equal(/\.author\b|artifactId:|ownerId:|studentId:/.test(response), false);
});

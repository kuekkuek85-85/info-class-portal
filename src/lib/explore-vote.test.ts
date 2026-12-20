import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  assignGames,
  checkExplorePicks,
  cleanSettings,
  cleanTitle,
  DEFAULT_EXPLORE_SETTINGS,
  isCandidate,
  isRealSeat,
  maskOwner,
  nextGames,
  rankExplore,
} from "./explore-vote.ts";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `game-upgrade__${10101 + i}`);

test("후보: 대표 게임·빈 코드·30번·숨긴 작품·다른 반은 뺀다", () => {
  const config = { classes: [1, 2, 3, 4], minHtmlLength: 200 };
  const base = { artifactId: "a", studentId: "10203", classNo: 2, html: "x".repeat(300), hidden: false };
  assert.equal(isCandidate(base, config, new Set()), true);
  assert.equal(isCandidate(base, config, new Set(["a"])), false);
  assert.equal(isCandidate({ ...base, html: "<p>" }, config, new Set()), false);
  assert.equal(isCandidate({ ...base, studentId: "10230" }, config, new Set()), false);
  assert.equal(isCandidate({ ...base, hidden: true }, config, new Set()), false);
  assert.equal(isCandidate({ ...base, classNo: 5 }, config, new Set()), false);
  assert.equal(isRealSeat("10801"), false);
});

test("만든 사람 이름·학번은 가리고 색 코드는 그대로", () => {
  const owner = { studentId: "10422", name: "홍길동" };
  assert.equal(maskOwner('홍길동 게임 "10422" #10422c 110422', owner), '○○○ 게임 "10000" #10422c 110422');
});

test("이름에 글자가 없으면 이름 없음", () => {
  assert.equal(cleanTitle(" . "), "");
  assert.equal(cleanTitle(" 2048  2 "), "2048 2");
});

test("배정: 두 반 56명이 6편씩 받으면 모든 게임이 5~7번, 내 게임은 안 온다", () => {
  const games = ids(57);
  const counts = new Map(games.map((id) => [id, 0]));
  for (const classNo of [2, 3]) {
    for (let seat = 1; seat <= 28; seat += 1) {
      const studentId = `10${classNo}${String(seat).padStart(2, "0")}`;
      const mine = games[(seat * classNo) % 57];
      const got = assignGames({ gameIds: games, mine, studentId, voterClasses: [2, 3], count: 6, seed: "s" });
      assert.equal(got.length, 6);
      assert.equal(new Set(got).size, 6);
      assert.equal(got.includes(mine), false);
      for (const id of got) counts.set(id, counts.get(id)! + 1);
    }
  }
  const values = [...counts.values()];
  assert.ok(Math.min(...values) >= 4 && Math.max(...values) <= 8, values.join());
});

test("배정: 교사 자리(30번)와 게임이 적을 때도 멈추지 않는다", () => {
  assert.equal(assignGames({ gameIds: ids(57), mine: null, studentId: "10230", voterClasses: [2, 3], count: 6, seed: "s" }).length, 6);
  assert.equal(assignGames({ gameIds: ids(3), mine: ids(3)[0], studentId: "10201", voterClasses: [2], count: 6, seed: "s" }).length, 2);
  assert.deepEqual(assignGames({ gameIds: [], mine: null, studentId: "10201", voterClasses: [2], count: 6, seed: "s" }), []);
});

test("더 받기는 가장 적게 해 본 게임부터", () => {
  const got = nextGames({
    gameIds: ["a", "b", "c", "d"],
    have: ["a"],
    mine: "b",
    playCounts: new Map([["c", 5], ["d", 1]]),
    studentId: "10201",
    count: 1,
  });
  assert.deepEqual(got, ["d"]);
});

test("투표: 해 본 게임만, 3표까지, 중복·내 게임 불가", () => {
  const options = { playedIds: new Set(["a", "b", "c", "d"]), mine: "m", max: 3, reasonMax: 10 };
  const p = (id: string, reason = "") => ({ id, reason });
  assert.deepEqual(checkExplorePicks([p("a", " 재미\n있다 ")], options), { ok: true, picks: [p("a", "재미 있다")] });
  assert.equal(checkExplorePicks([p("a"), p("b"), p("c"), p("d")], options).ok, false);
  assert.equal(checkExplorePicks([p("a"), p("a")], options).ok, false);
  assert.equal(checkExplorePicks([p("m")], options).ok, false);
  assert.equal(checkExplorePicks([p("z")], options).ok, false);
  assert.equal(checkExplorePicks(null, options).ok, false);
});

const ballot = (studentId: string, played: string[], picks: string[]) => ({
  studentId,
  classNo: Number(studentId.slice(2, 3)),
  played,
  picks: picks.map((id) => ({ id, reason: "" })),
});

test("집계: 두 반 표를 합치고, 30번 표는 세지 않는다", () => {
  const rows = rankExplore(
    [{ id: "a", classNo: 1 }, { id: "b", classNo: 1 }, { id: "c", classNo: 4 }],
    [
      ballot("10201", ["a", "b", "c"], ["a"]),
      ballot("10301", ["a", "c"], ["a", "c"]),
      ballot("10330", ["b"], ["b"]),
    ],
    { ...DEFAULT_EXPLORE_SETTINGS },
  );
  const a = rows.find((r) => r.id === "a")!;
  assert.deepEqual([a.votes, a.players, a.rate, a.votesByClass], [2, 2, 1, { "2": 1, "3": 1 }]);
  const b = rows.find((r) => r.id === "b")!;
  assert.deepEqual([b.votes, b.players, b.selected], [0, 1, false]);
  assert.equal(rows.find((r) => r.id === "c")!.rank, 1);
});

test("뽑기: 반마다 상위 N, 뺀 게임 제외, 동점은 득표율로 가르고 그것도 같으면 공동", () => {
  const games = ["a", "b", "c", "d"].map((id) => ({ id, classNo: 1 }));
  const ballots = [
    ballot("10201", ["a", "b", "c", "d"], ["a", "b", "c"]),
    ballot("10202", ["b", "d"], ["d"]),
  ];
  const pick = (settings: object) =>
    rankExplore(games, ballots, { ...DEFAULT_EXPLORE_SETTINGS, ...settings }).filter((r) => r.selected).map((r) => r.id);
  // a, c 는 1표/1명(100%), b, d 는 1표/2명(50%)
  assert.deepEqual(pick({ topPerClass: 1 }), ["a", "c"]);
  assert.deepEqual(pick({ topPerClass: 1, excludedIds: ["a"] }), ["c"]);
  assert.deepEqual(pick({ groupBy: "all", topTotal: 4 }), ["a", "c", "b", "d"]);
});

test("설정 다듬기: 이상한 값은 지금 값을 지킨다", () => {
  const now = { ...DEFAULT_EXPLORE_SETTINGS, excludedIds: ["x"] };
  assert.deepEqual(cleanSettings({ topPerClass: -1, groupBy: "?", excludedIds: [1] }, now), now);
  assert.equal(cleanSettings({ topPerClass: 4 }, now).topPerClass, 4);
});

test("37차 투표·반대항전 기록·학생 작품에 쓰지 않는다", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const store = read("./explore-vote-store.ts");
  const used = new Set([...store.matchAll(/COLLECTIONS\.(\w+)/g)].map((m) => m[1]));
  assert.deepEqual([...used].sort(), ["exploreBundles", "exploreVotes"]);
  for (const path of ["./explore-vote-store.ts", "../app/api/student/explore/route.ts", "../app/api/teacher/explore/route.ts"]) {
    const source = read(path);
    assert.equal(/setGameVote|deleteGameVote|upsertFeedback|markPlayed|recordPracticeBest|saveArtifact|upsertArtifact/.test(source), false, path);
  }
  const collections = read("./db.ts");
  for (const name of ["exploreVotes", "exploreBundles"]) assert.ok(collections.includes(`${name}: "${name}"`));
});

// 만든 반은 12/21 교사 요청(반별 탭)으로 싣는다. 만든 사람과 작품 ID 는 여전히 싣지 않는다
test("학생 API 응답에 만든 사람·작품 ID 를 싣지 않는다", () => {
  const source = readFileSync(new URL("../app/api/student/explore/route.ts", import.meta.url), "utf8");
  assert.equal(/author|artifactId:|studentId: game/.test(source), false);
});

test("전부 보이기: 내 게임만 빼고 모두, 학생마다 시작점이 다르다", () => {
  const gameIds = Array.from({ length: 20 }, (_, i) => `g${i}`);
  const base = { gameIds, voterClasses: [2, 3], count: 6, seed: "s", take: gameIds.length };
  const a = assignGames({ ...base, mine: "g3", studentId: "10201" });
  const b = assignGames({ ...base, mine: null, studentId: "10202" });
  assert.equal(a.length, 19);
  assert.ok(!a.includes("g3"));
  assert.equal(new Set(b).size, 20);
  assert.notEqual(a[0], b[0]);
});

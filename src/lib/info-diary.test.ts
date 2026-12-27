import assert from "node:assert/strict";
import { test } from "node:test";

import { PLAN_43D } from "../../scripts/lesson43d-plan.ts";
import {
  ANIMALS,
  ANIMAL_RULES,
  buildDiary,
  diarySentence,
  isClassmateSeat,
  moodSentenceEnd,
  moodStats,
  pickAnimal,
  topWords,
  type ClassMoodCounts,
  type DiaryLine,
} from "./info-diary.ts";

const sections = [
  { activityId: "a", heading: "미래 그리기" },
  { activityId: "b", heading: "블록 코딩 진단" },
];
const line = (date: string, activityId: string, valence: number | null, reflection: string[] = [], reason = ""): DiaryLine => ({
  sessionId: date,
  date,
  lessonNo: Number(date.slice(-2)),
  title: "똥피하기 게임 — 충돌 처리",
  activityId,
  mood: valence === null ? null : { label: valence > 0 ? "뿌듯한" : "지친", color: "#fc0", valence, arousal: 1, reason },
  reflection,
});
const noClass: ClassMoodCounts = { overall: {}, students: 0, byUnit: {} };

test("본인 체크인은 한 건도 빼지 않고, 오리엔테이션(통 없음)은 첫 묶음으로", () => {
  const lines = [line("2026-08-10", "", 2), line("2026-08-12", "a", 1, ["재밌었다"]), line("2026-09-14", "b", null, ["미로 어려웠다"]), line("2026-09-15", "x", -2)];
  const d = buildDiary(lines, sections, noClass, () => false);
  assert.equal(d.units.flatMap((u) => u.lines).length, 4);
  assert.equal(d.units[0].heading, "미래 그리기");
  assert.equal(d.units[0].lines[0].date, "2026-08-10");
  // 이름표에 없는 통은 앞 묶음으로
  assert.equal(d.units[1].lines.length, 2);
  assert.equal(d.totals.checkins, 3);
  assert.equal(d.totals.reflections, 2);
  assert.ok(d.badges.some((b) => b.name === "첫걸음"));
});

test("우리 반: 5명 미만 칸은 숨기고, 학번 없이 숫자만", () => {
  const cls: ClassMoodCounts = {
    overall: { 뿌듯한: { times: 20, students: 8 }, 지친: { times: 3, students: 2 } },
    students: 12,
    byUnit: { "미래 그리기": { labels: { 뿌듯한: { times: 6, students: 6 } }, students: 6 }, "블록 코딩 진단": { labels: { 지친: { times: 4, students: 4 } }, students: 4 } },
  };
  const d = buildDiary([line("2026-08-12", "a", 2), line("2026-09-14", "b", -2)], sections, cls, () => false);
  assert.deepEqual(d.classTop.map((c) => c.label), ["뿌듯한"]);
  assert.equal(d.units[0].classTop, "뿌듯한");
  assert.equal(d.units[1].classTop, null);
  assert.equal(d.insights.sameAsMe?.friends, 7);
  assert.ok(!JSON.stringify(d).match(/10\d{3}/));
});

test("자주 쓴 낱말: 위기 글은 빼고 조사를 뗀다", () => {
  const words = topWords(["충돌이 어려웠다", "충돌을 고쳤다", "죽고 싶다 충돌"], (t) => t.includes("죽고"));
  assert.deepEqual(words[0], { word: "충돌", times: 2 });
});

test("일기 문장: 정해진 규칙으로 자연스럽게", () => {
  assert.equal(moodSentenceEnd("뿌듯한"), "뿌듯했어요");
  assert.equal(moodSentenceEnd("실망스러운"), "실망스러웠어요");
  assert.equal(moodSentenceEnd("재미있는"), "재미있었어요");
  assert.equal(moodSentenceEnd("긍정적인"), "긍정적이었어요");
  assert.equal(moodSentenceEnd("기쁜"), "기뻤어요");
  assert.equal(diarySentence(line("2026-10-14", "a", 2)), "10월 14일, 똥피하기 게임 - 충돌 처리 시간에 나는 뿌듯했어요.");
});

test("마음 동물: 규칙표의 동물이 모두 있고, 기록이 적으면 병아리, 밝아지면 나비", () => {
  for (const r of ANIMAL_RULES) assert.ok(ANIMALS[r.key], r.key);
  assert.equal(pickAnimal(moodStats([{ valence: 1, arousal: 1 }])), "chick");
  const up = [-3, -3, -2, -2, 2, 2, 3, 3].map((v) => ({ valence: v, arousal: 0 }));
  assert.equal(pickAnimal(moodStats(up)), "butterfly");
  const low = [-2, -2, -1, -2].map((v) => ({ valence: v, arousal: -2 }));
  assert.equal(pickAnimal(moodStats(low)), "hedgehog");
  assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(ANIMALS)));
});

test("좌석: 1~29번만 우리 반 집계에", () => {
  assert.ok(isClassmateSeat("10105"));
  assert.ok(!isClassmateSeat("10130"));
  assert.ok(!isClassmateSeat("10195"));
});

test("43차 B 계획: 대기 > 나의 정보 일기 > 활동 설문, 일기 켬, 돌아보기 끔", () => {
  assert.deepEqual(PLAN_43D.phaseOrder, ["waiting", "mooddiary", "build"]);
  assert.equal(PLAN_43D.phaseLabels?.mooddiary, "나의 정보 일기");
  assert.equal(PLAN_43D.activity?.infoDiary, true);
  assert.equal(PLAN_43D.activity?.moodReport, true);
  assert.equal(PLAN_43D.activity?.portfolio, false);
  assert.ok(PLAN_43D.activity?.worksheet.every((q) => q.phase === "build"));
  assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(PLAN_43D)));
});

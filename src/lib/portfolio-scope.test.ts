import assert from "node:assert/strict";
import { test } from "node:test";

import { groupMoodByUnit, isMoodSession, isPortfolioSession, looksLikeCode, skipPortfolioAnswer } from "./portfolio-scope.ts";
import type { ClassSession } from "./types.ts";

const ses = (over: Record<string, unknown>) =>
  ({ id: "x", title: "", date: "2026-12-01", rehearsal: false, activity: { activityId: "a" }, ...over }) as unknown as ClassSession;

const MT_SECTIONS = [{ activityId: "mt-2026-2", heading: "감정", subhead: "" }];
const INFO_SECTIONS = [
  { activityId: "future-2040", heading: "미래 그리기", subhead: "" },
  { activityId: "game-explore", heading: "게임 투표·2차 반대항전", subhead: "" },
  { activityId: "game-contest2", heading: "게임 투표·2차 반대항전", subhead: "" },
];

test("마음 톡톡(scope 없음): 예전 규칙 그대로", () => {
  const current = ses({ title: "디지털 마음 톡톡 - 마무리", groupKey: "mt-tue-2", date: "2026-12-22", activity: { activityId: "mt-final" } });
  // 이름표 없음: 마음 톡톡 제목이면 분반·날짜와 상관없이 모은다
  assert.equal(isPortfolioSession(ses({ title: "디지털 마음 톡톡 3회기", groupKey: "mt-thu-2", activity: { activityId: "mt-2026-3" } }), current, [], undefined), true);
  assert.equal(isPortfolioSession(ses({ title: "정보 1", activity: { activityId: "future-2040" } }), current, [], undefined), false);
  assert.equal(isPortfolioSession(ses({ title: "디지털 마음 톡톡", activity: { activityId: "mt-final" } }), current, [], undefined), false);
  assert.equal(isPortfolioSession(ses({ title: "디지털 마음 톡톡", activity: { activityId: "mt-2026-2__rehearsal" } }), current, [], undefined), false);
  // 이름표 있음: 같은 분반·지난 날짜·적은 통만
  const mine = ses({ title: "디지털 마음 톡톡 2회기", groupKey: "mt-tue-2", activity: { activityId: "mt-2026-2" } });
  assert.equal(isPortfolioSession(mine, current, MT_SECTIONS, undefined), true);
  assert.equal(isPortfolioSession({ ...mine, groupKey: "mt-thu-2" } as ClassSession, current, MT_SECTIONS, undefined), false);
  assert.equal(isPortfolioSession({ ...mine, date: "2026-12-29" } as ClassSession, current, MT_SECTIONS, undefined), false);
  // 답은 하나도 빼지 않는다, 마음일기는 마음 톡톡 제목만
  assert.equal(skipPortfolioAnswer("dg_impl1_submit", "import turtle", undefined), false);
  assert.equal(isMoodSession(ses({ title: "디지털 마음 톡톡 2회기", groupKey: "mt-tue-2" }), undefined), true);
  assert.equal(isMoodSession(ses({ title: "똥피하기 게임", classNo: 3 }), undefined), false);
});

test("정보(regular): 정규 반·적은 통·지난 날짜만, 리허설과 분반 제외", () => {
  const current = ses({ title: "1년 돌아보기", classNo: 3, date: "2026-12-24", activity: { activityId: "info-wrap-2026" } });
  const past = ses({ title: "타임머신", classNo: 1, activity: { activityId: "future-2040" } });
  assert.equal(isPortfolioSession(past, current, INFO_SECTIONS, "regular"), true);
  assert.equal(isPortfolioSession({ ...past, rehearsal: true } as ClassSession, current, INFO_SECTIONS, "regular"), false);
  assert.equal(isPortfolioSession({ ...past, groupKey: "hai-tue-2" } as ClassSession, current, INFO_SECTIONS, "regular"), false);
  assert.equal(isPortfolioSession({ ...past, date: "2026-12-28" } as ClassSession, current, INFO_SECTIONS, "regular"), false);
  assert.equal(isPortfolioSession(ses({ classNo: 1, activity: { activityId: "block-diagnostic" } }), current, INFO_SECTIONS, "regular"), false);
  assert.equal(isPortfolioSession(ses({ classNo: 3, date: "2026-12-24", activity: { activityId: "info-wrap-2026" } }), current, INFO_SECTIONS, "regular"), false);
  assert.equal(isMoodSession(ses({ title: "똥피하기 게임", classNo: 3 }), "regular"), true);
  assert.equal(isMoodSession(ses({ title: "디지털 마음 톡톡", groupKey: "mt-tue-2" }), "regular"), false);
  assert.equal(isMoodSession(ses({ title: "똥피하기", classNo: 3, rehearsal: true }), "regular"), false);
});

test("정보: 코드·게임 HTML 칸과 코드처럼 보이는 답은 뺀다", () => {
  for (const key of ["dg_impl1_submit", "mb34_vibe", "gu36_html", "dg18_impl1_check", "poke_stage", "apply_move_star", "sc_q3"]) {
    assert.equal(skipPortfolioAnswer(key, "아무 글", "regular"), true, key);
  }
  assert.equal(skipPortfolioAnswer("mb24_share1", "basic.forever(function () {})", "regular"), true);
  assert.equal(skipPortfolioAnswer("mb34_link", "https://makecode.microbit.org/_abc123", "regular"), false);
  assert.equal(skipPortfolioAnswer("de11_reflect", "개인정보를 지키려면 비밀번호를 바꿔야 한다", "regular"), false);
  assert.equal(looksLikeCode("<!DOCTYPE html><html>"), true);
  assert.equal(looksLikeCode("나는 게임을 더 재미있게 만들고 싶었다."), false);
});

test("마음일기 묶음: 같은 이름은 한 묶음, 오리엔테이션은 첫 묶음, 오늘은 맨 끝, 모르는 통은 뺀다", () => {
  const p = (activityId: string, date: string, moodLabel: string, valence: number, reason = "") => ({
    activityId, lessonNo: 1, title: "", date, moodLabel, valence, arousal: 1, color: "#fff", reason,
  });
  const out = groupMoodByUnit(
    [
      p("", "2026-08-10", "설렘", 3),
      p("future-2040", "2026-08-12", "설렘", 2, "재밌을 것 같아서"),
      p("future-2040", "2026-08-13", "피곤", -1),
      p("game-explore", "2026-12-21", "신남", 4),
      p("game-contest2", "2026-12-22", "신남", 2),
      p("unknown", "2026-09-01", "슬픔", -3),
      p("info-wrap-2026", "2026-12-24", "편안", 1),
    ],
    INFO_SECTIONS,
    "info-wrap-2026",
  );
  assert.deepEqual(out.map((u) => [u.label, u.moodLabel, u.valence, u.times]), [
    ["미래 그리기", "설렘", 1.3, 3],
    ["게임 투표·2차 반대항전", "신남", 3, 2],
    ["오늘", "편안", 1, 1],
  ]);
  assert.equal(out[0].reason, "재밌을 것 같아서");
  assert.deepEqual(out.map((u) => u.lessonNo), [1, 2, 3]);
});

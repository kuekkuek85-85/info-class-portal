import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sessionInScope, getSubjectScope, summarizeForPrompt, recordCommentsCsv, capComment,
  summarizeInfoPerformance, buildCommentPrompt, INFO_COMMENT_MAX,
} from "./record-comment-core.ts";

test("정보: 수행평가2(33~35차)까지 포함, 36차 제외", () => {
  const info = getSubjectScope("info-2")!;
  assert.equal(sessionInScope({ classNo: 2, lessonNo: 35 }, info), true);
  assert.equal(sessionInScope({ classNo: 2, lessonNo: 36 }, info), false);
});
test("정보 요약: 수행평가 칸만 싣고 다른 칸·다른 활동은 뺀다, 같은 칸은 한 번만", () => {
  const out = summarizeInfoPerformance([
    { lessonNo: 7, title: "리포트 쓰기", activityId: "career-plan", activityLabels: [], written: true, reflectionAnswers: ["성찰글"],
      worksheetAnswers: [{ key: "news_title", label: "기사 제목", value: "가상 제목 A" }, { key: "job", label: "직업", value: "빼야 할 값" }] },
    { lessonNo: 8, title: "리포트 마감", activityId: "career-plan", activityLabels: [], written: true, reflectionAnswers: [],
      worksheetAnswers: [{ key: "news_title", label: "기사 제목", value: "가상 제목 A" }] },
    { lessonNo: 34, title: "프로젝트", activityId: "microbit-makecode", activityLabels: [], written: true, reflectionAnswers: [],
      worksheetAnswers: [{ key: "mb34_impl", label: "구현한 기능", value: "흔들면 피하기 게임 시작" }] },
  ]);
  assert.ok(out.includes("[수행평가1 디지털 시민 리포트]") && out.includes("[수행평가2 피지컬 컴퓨팅 프로젝트]"));
  assert.equal(out.split("가상 제목 A").length - 1, 1);
  assert.ok(!out.includes("빼야 할 값") && !out.includes("성찰글"));
  assert.ok(out.includes("똥 피하기 게임"));
});
test("정보 요약: 제출물이 없으면 참여 여부로 대체하거나 확인 필요 표시", () => {
  const joined = summarizeInfoPerformance([
    { lessonNo: 9, title: "디지털 윤리", activityId: "digital-ethics", activityLabels: [], written: true, reflectionAnswers: ["x"], worksheetAnswers: [] },
  ]);
  assert.ok(joined.includes("이 단원 수업 활동에는 참여함"));
  assert.ok(joined.includes("[확인 필요: 수행평가2 피지컬 컴퓨팅 프로젝트 제출물 없음]"));
});
test("정보 프롬프트는 4문장 형식, 다른 과목은 그대로", () => {
  assert.ok(buildCommentPrompt("정보 2반", "요약", false, undefined, "info-pa").includes("모두 4문장"));
  assert.ok(!buildCommentPrompt("진로탐색 화 1기", "요약", false).includes("모두 4문장"));
  assert.ok(INFO_COMMENT_MAX * 3 <= 1500);
});
test("정보: 다른 반·리허설·분반세션 제외", () => {
  const info = getSubjectScope("info-2")!;
  assert.equal(sessionInScope({ classNo: 3, lessonNo: 10 }, info), false);
  assert.equal(sessionInScope({ classNo: 2, lessonNo: 10, rehearsal: true }, info), false);
  assert.equal(sessionInScope({ classNo: 2, lessonNo: 10, groupKey: "mt-tue-1" }, info), false);
});
test("주제선택 화 1기: 그 분반 세션만 (목·2기 제외)", () => {
  const mt = getSubjectScope("mt-tue-1")!;
  assert.equal(sessionInScope({ classNo: 5, lessonNo: 4, groupKey: "mt-tue-1" }, mt), true);
  assert.equal(sessionInScope({ classNo: 5, lessonNo: 4, groupKey: "mt-thu-1" }, mt), false);
  assert.equal(sessionInScope({ classNo: 5, lessonNo: 4, groupKey: "mt-tue-2" }, mt), false);
});
test("진로탐색 목 1기: 그 분반 세션만", () => {
  const hai = getSubjectScope("hai-thu-1")!;
  assert.equal(sessionInScope({ classNo: 5, lessonNo: 4, groupKey: "hai-thu-1" }, hai), true);
  assert.equal(sessionInScope({ classNo: 5, lessonNo: 4, groupKey: "hai-tue-1" }, hai), false);
});
test("MT 요약(sensitive)엔 학생 글이 없다", () => {
  const recs = [{
    lessonNo: 3, title: "감정 낱말", activityLabels: ["마음일기"], written: true,
    reflectionAnswers: ["오늘 너무 슬펐다 비밀글"],
    worksheetAnswers: [{ label: "경험", value: "친구와 싸워서 화가 났다" }],
  }];
  const out = summarizeForPrompt(recs, true);
  assert.ok(!out.includes("슬펐다"));
  assert.ok(!out.includes("싸워서"));
  assert.ok(out.includes("감정 낱말"));
});
test("정보 요약(non-sensitive)엔 성찰 텍스트가 들어간다", () => {
  const recs = [{
    lessonNo: 7, title: "디지털 시민", activityLabels: [], written: true,
    reflectionAnswers: ["출처를 밝히는 것이 중요하다고 느꼈다"], worksheetAnswers: [],
  }];
  assert.ok(summarizeForPrompt(recs, false).includes("출처를 밝히는"));
});
test("CSV: BOM·헤더·쉼표/줄바꿈/따옴표 이스케이프", () => {
  const csv = recordCommentsCsv([{ subject: "정보 2반", group: "2반", studentId: "10203", name: "홍길동", text: '발표함, 그리고 "정리"함\n잘함' }]);
  assert.ok(csv.startsWith("﻿"));
  assert.ok(csv.includes("과목,반/분반,학번,이름,세특"));
  assert.ok(csv.includes('"발표함, 그리고 ""정리""함\n잘함"'));
});
test("capComment: 200자 상한", () => {
  assert.ok(capComment("가".repeat(400)).length <= 200);
});
test("capComment: 줄바꿈·연속공백을 한 칸으로 잇는다", () => {
  assert.equal(capComment("발표함.\n정리함."), "발표함. 정리함.");
  assert.equal(capComment("가  나\t다"), "가 나 다");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sessionInScope, getSubjectScope, summarizeForPrompt, recordCommentsCsv, capComment,
  summarizeInfoPerformance, buildCommentPrompt, INFO_COMMENT_MAX, analyzeMakecode, scoreExcellence,
  pickExcellent, EXCELLENT_MAX, EXCELLENT_MIN, easyWords, quoteProjectTopic,
  isSensitiveSubject, isTeacherOrTestSeat, summarizeMtDomains, summarizeHaiStages, pickHaiAppName, haiFinalAppRef, ELECTIVE_COMMENT_MAX,
  styleIssues, MT_STYLE_EXAMPLE, isProperAppName, haiNamesToAvoid, mergesActivities, firstPersonIn, observerView, MT_DOMAINS, maskNames, SENTENCE_MAX,
  estimateLevel, levelLine, isLevel, varyHaiToolWord, haiEasyWords,
} from "./record-comment-core.ts";

test("정보: 수행평가2(33~35차)까지 포함, 36차 제외", () => {
  const info = getSubjectScope("info-2")!;
  assert.equal(sessionInScope({ classNo: 2, lessonNo: 35 }, info), true);
  assert.equal(sessionInScope({ classNo: 2, lessonNo: 36 }, info), false);
});
const rec = (lessonNo: number, activityId: string, answers: [string, string][], extra: object = {}) => ({
  lessonNo, title: "t", activityId, activityLabels: [], written: true, reflectionAnswers: ["성찰글"],
  worksheetAnswers: answers.map(([key, value]) => ({ key, label: key, value })), ...extra,
});
test("정보 요약: 네 덩어리로 나눠 그 칸만 싣고, 같은 칸은 한 번만", () => {
  const out = summarizeInfoPerformance([
    rec(5, "career-plan", [["job", "가상 직업 수의사"], ["task1", "빼야 할 값"]]),
    rec(7, "career-plan", [["news_title", "가상 제목 A"]]),
    rec(8, "career-plan", [["news_title", "가상 제목 A"]]),
    rec(11, "digital-ethics", [["de11_cause", "가상 원인"], ["de11_reflect", "가족 이야기"]]),
    rec(33, "microbit-makecode", [["mb33_what", "가상 문제"]]),
    rec(34, "microbit-makecode", [["mb34_impl", "흔들면 피하기 게임 시작"]]),
  ]);
  for (const n of [1, 2, 3, 4]) assert.ok(out.includes(`[${n}문장 근거:`));
  assert.ok(!out.includes("[5문장 근거"));
  assert.ok(out.includes("가상 직업 수의사") && out.includes("가상 원인") && out.includes("가상 문제"));
  assert.equal(out.split("가상 제목 A").length - 1, 1);
  assert.ok(!out.includes("빼야 할 값") && !out.includes("성찰글") && !out.includes("가족 이야기"));
  assert.ok(out.includes("똥 피하기 게임"));
});
test("정보 요약: 코드는 원문 대신 센서·출력 이름만, 우수면 5문장 근거", () => {
  const code = "def on_gesture_shake():\n    music.play(1)\ninput.on_gesture(Gesture.SHAKE, on_gesture_shake)\nbasic.forever(f)\nif x > 3:\n    basic.show_icon(IconNames.HEART)\n# 비밀 문자열";
  const out = summarizeInfoPerformance(
    [rec(34, "microbit-makecode", [], { vibe: [{ key: "mb34_vibe", code, tries: 4, mine: true }] })],
    { reasons: ["가상 우수 근거"] },
  );
  assert.ok(out.includes("가속도 센서") && out.includes("스피커") && out.includes("LED 화면"));
  assert.ok(!out.includes("비밀 문자열") && !out.includes("on_gesture_shake"));
  // 코드 덩어리 하나뿐이라 우수 문장은 2번째 (빠진 덩어리는 번호를 당긴다)
  assert.ok(out.includes("[2문장 근거: 우수 학생") && out.includes("가상 우수 근거"));
  assert.ok(!out.includes("[3문장 근거"));
});
test("analyzeMakecode: 센서·출력·조건·반복", () => {
  const a = analyzeMakecode("input.on_button_pressed(Button.A, f)\nif input.temperature() > 30:\n    pins.servo_write_pin(AnalogPin.P0, 90)\nbasic.forever(g)");
  assert.deepEqual(a.sensors, ["버튼", "온도 센서"]);
  assert.deepEqual(a.actuators, ["서보 모터"]);
  assert.equal(a.ifs, 1);
  assert.equal(a.loops, 1);
});
test("정보 요약: 제출물 없는 덩어리는 빼고, 모두 없으면 빈 문자열", () => {
  const only1 = summarizeInfoPerformance([rec(7, "career-plan", [["news_title", "가상 제목"]])]);
  assert.ok(only1.includes("[1문장 근거:") && !only1.includes("[2문장 근거"));
  assert.ok(!only1.includes("확인 필요") && !only1.includes("제출물 없음"));
  const none = summarizeInfoPerformance([
    { lessonNo: 9, title: "디지털 윤리", activityId: "digital-ethics", activityLabels: [], written: true, reflectionAnswers: ["x"], worksheetAnswers: [] },
  ]);
  assert.equal(none, "");
  assert.equal(summarizeInfoPerformance([], { reasons: ["x"] }), "");
});
test("어려운 용어는 쉬운 말로, 조사도 받침에 맞게", () => {
  assert.equal(easyWords("동조 심리를 이해함"), "남을 따라 하려는 마음을 이해함");
  assert.equal(easyWords("방관자 효과가 생김"), "보고도 모른 척하는 태도가 생김");
  assert.equal(easyWords("익명성을 악용함"), "이름이 드러나지 않는 점을 악용함");
  assert.equal(easyWords("경각심으로 대처함"), "조심하는 마음으로 대처함");
  assert.equal(capComment("동조심리는 위험함."), "남을 따라 하려는 마음은 위험함.");
});
test("프로젝트 주제는 작은따옴표로, 이미 있으면 그대로", () => {
  assert.equal(
    quoteProjectTopic("다가올 때만 작동하도록 돕는 자동문 제작을 프로젝트 주제로 정함."),
    "다가올 때만 작동하도록 돕는 '자동문 제작'을 프로젝트 주제로 정함.",
  );
  assert.equal(quoteProjectTopic("'자동문 제작'을 프로젝트 주제로 정함."), "'자동문 제작'을 프로젝트 주제로 정함.");
  assert.equal(quoteProjectTopic("약 알리미를 프로젝트 주제로 정함."), "약 '알리미'를 프로젝트 주제로 정함.");
  assert.equal(quoteProjectTopic("불편을 해결할 문제로 정함."), "불편을 해결할 문제로 정함.");
  assert.equal(capComment("자동문 제작을 프로젝트 주제로 정함."), "'자동문 제작'을 프로젝트 주제로 정함.");
});
test("정보 프롬프트: 교사 고친 본에서 뽑은 규칙(따옴표, ~기 명사형, ~함을, 나란히 꼴)", () => {
  const p = buildCommentPrompt("정보 1반", "요약", false, undefined, "info-pa");
  assert.ok(p.includes("작은따옴표") && p.includes("'자동문 제작'"));
  assert.ok(p.includes("원두를 가는 일") && p.includes("필요성을 강조함") && p.includes("예방 방안과"));
});
test("정보 프롬프트: 대놓고 쓰는 희망 직업 표현·명사 나열 금지 규칙", () => {
  const p = buildCommentPrompt("정보 2반", "요약", false, undefined, "info-pa");
  assert.ok(p.includes("희망 직업으로 정하고") && p.includes("맞지 않으면"));
  assert.ok(p.includes("개조식") && p.includes("생활 속 불편을 해결할 문제로 정의함"));
  assert.ok(p.includes("동조 심리"));
});
test("우수 점수: 빠짐없고 자세하고 AI를 다듬은 학생이 높다, 반마다 10명까지", () => {
  const long = "가".repeat(300);
  const full = [
    rec(5, "career-plan", [["job", long], ["news_title", long], ["news_scene", long], ["news_change", long], ["news_real", long], ["news_interview", long], ["news_caption", long]]),
    rec(11, "digital-ethics", [["de11_case", long], ["de11_cause", long], ["de11_cope", long], ["de11_prevent_self", long], ["de11_prevent_group", long], ["de11_grill_ans", long]]),
    rec(35, "microbit-makecode", [["mb33_who", long], ["mb33_when", long], ["mb33_what", long], ["mb33_state_now", long], ["mb33_state_goal", long], ["mb33_in", long], ["mb33_out", long], ["mb33_func", long], ["mb33_algo", long], ["mb34_impl", long], ["mb34_missed", long], ["mb35_test_ok", long], ["mb35_test_fix", long]], { vibe: [{ key: "mb34_vibe", code: "basic.show_icon(1)", tries: 4, mine: false }] }),
  ];
  const top = scoreExcellence(full);
  const thin = scoreExcellence([rec(7, "career-plan", [["news_title", "짧음"]])]);
  assert.equal(top.score, 100);
  assert.ok(thin.score < EXCELLENT_MIN && top.reasons.length >= 4);
  const scores = new Map(Array.from({ length: 15 }, (_, i) => [`1${String(i).padStart(4, "0")}`, 80 + i] as [string, number]));
  scores.set("19999", 50);
  const picked = pickExcellent(scores);
  assert.equal(picked.size, EXCELLENT_MAX);
  assert.ok(!picked.has("19999") && picked.has("10014"));
});
test("정보 프롬프트는 다섯 덩어리 형식, 다른 과목은 그대로", () => {
  assert.ok(buildCommentPrompt("정보 2반", "요약", false, undefined, "info-pa").includes("N문장 근거"));
  assert.ok(!buildCommentPrompt("진로탐색 화 1기", "요약", false).includes("N문장 근거"));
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
test("2기 4개 분반: 자기 분반 세션만, 리허설 제외, 마음 톡톡은 민감 과목", () => {
  for (const key of ["mt-tue-2", "mt-thu-2", "hai-tue-2", "hai-thu-2"]) {
    const s = getSubjectScope(key)!;
    assert.ok(s, key);
    assert.equal(sessionInScope({ classNo: 1, lessonNo: 205, groupKey: key }, s), true);
    assert.equal(sessionInScope({ classNo: 1, lessonNo: 205, groupKey: key.replace("-2", "-1") }, s), false);
    assert.equal(sessionInScope({ classNo: 1, lessonNo: 205, groupKey: key, rehearsal: true }, s), false);
    assert.equal(isSensitiveSubject(s), key.startsWith("mt-"));
  }
});
test("교사·테스트 좌석은 명단에서 뺀다", () => {
  assert.equal(isTeacherOrTestSeat("10590"), true);
  assert.equal(isTeacherOrTestSeat("10130"), true);
  assert.equal(isTeacherOrTestSeat("10501"), false);
  assert.equal(isTeacherOrTestSeat("10429"), false);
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

// ---------------------------------------------------------------- 주제선택 4영역 · 진로탐색 단계 (2026-12-15)
const erec = (lessonNo: number, extra: Partial<import("./record-comment-core.ts").StudentSessionRecord>) => ({
  lessonNo, title: `${lessonNo}차`, activityLabels: [], written: true, reflectionAnswers: [], worksheetAnswers: [], ...extra,
});

test("주제선택: 영역별 근거, 기록 없는 영역은 빠지고 감정 글은 안 나간다", () => {
  const s = summarizeMtDomains([
    erec(202, { filled: [{ key: "word1", kind: "text", len: 40 }, { key: "draft", kind: "long", len: 120 }] }),
    erec(207, {
      filled: [{ key: "rule_ideas", kind: "rows", len: 80 }, { key: "pd_game", kind: "dilemma_game", len: 300 }],
      shared: [{ key: "rule_ideas", value: '[{"rule":"복도에서 뛰지 않기"}]' }, { key: "draft", value: "비밀 감정 글" }],
    }),
  ]);
  assert.match(s, /\[1문장 근거: 자기 영역/);
  assert.match(s, /\[2문장 근거: 공동체 영역/);
  assert.doesNotMatch(s, /대인관계|마음건강/);
  assert.match(s, /학생 의견: 복도에서 뛰지 않기/);
  assert.doesNotMatch(s, /비밀 감정 글/);
  assert.match(s, /딜레마 게임 \(낸 것: 글·참여 기록|딜레마 게임 \(낸 것: 참여 기록/);
});
test("주제선택: 기록이 전혀 없으면 빈 문자열", () => {
  assert.equal(summarizeMtDomains([erec(202, {})]), "");
});
test("진로탐색 앱 이름: 발표(final_pitch) > 발표 대본 도입 > 기획(mvp_one)", () => {
  assert.deepEqual(pickHaiAppName({ mvp_one: "날씨 앱", final_pitch: "우산 알림 앱" }), { name: "우산 알림 앱", from: "발표" });
  assert.deepEqual(
    pickHaiAppName({ mvp_one: "날씨 앱", script: "[도입] 안녕하세요. 제가 만든 앱을 소개합니다. 비 오는 날 알림이\n[문제] ..." }),
    { name: "비 오는 날 알림이", from: "발표" },
  );
  assert.deepEqual(pickHaiAppName({ mvp_one: "날씨 앱", script: "[문제] 이 앱은 ..." }), { name: "날씨 앱", from: "기획" });
  assert.equal(pickHaiAppName({}), null);
});
test("진로탐색 앱 이름 일반화: 고유 이름은 결과에 그대로 쓰면 다시 쓴다", () => {
  assert.ok(isProperAppName("냠냠알리미 2.0"));
  assert.ok(isProperAppName("오늘 날짜를 누르면 급식 메뉴가 뜨는 앱"));
  assert.ok(isProperAppName("수학대리로봇"));
  assert.ok(!isProperAppName("급식 메뉴 알림 앱"));
  assert.ok(!isProperAppName("자동차 게임"));
  assert.deepEqual(haiNamesToAvoid("[앱 주제] '냠냠알리미 2.0' (발표 단계 기준)\n..."), ["냠냠알리미 2.0"]);
  assert.deepEqual(haiNamesToAvoid("[앱 주제] '급식 메뉴 알림 앱' (기획 단계 기준)"), []);
  const avoid = ["냠냠알리미 2.0"];
  assert.ok(styleIssues("'냠냠알리미 2.0'을 기획함.", { avoid }).some((s) => s.includes("일반 이름")));
  assert.ok(!styleIssues("'급식 안내 앱'을 기획함.", { avoid }).some((s) => s.includes("일반 이름")));
  const p = buildCommentPrompt("진로탐색", "요약", false, "", "hai-stage");
  assert.match(p, /'냠냠알리미 2\.0' -> '급식 안내 앱'/);
});
test("진로탐색: 앱 주제 머리 + 단계 덩어리, 링크·AI 검토는 했음만", () => {
  const s = summarizeHaiStages([
    erec(102, {
      worksheetAnswers: [
        { key: "problem_what", label: "x", value: "아침마다 우산을 깜빡함" },
        { key: "mvp_one", label: "x", value: "날씨 앱" },
        { key: "build_url", label: "x", value: "https://secret.example/app" },
      ],
      filled: [{ key: "build_url", kind: "text", len: 26 }],
    }),
    erec(104, { filled: [{ key: "ai_review", kind: "ai_review", len: 500 }], worksheetAnswers: [{ key: "fix4", label: "x", value: "알림 시간을 고침" }] }),
    erec(105, { worksheetAnswers: [{ key: "fix5", label: "x", value: "버튼을 크게 바꿈" }] }),
    erec(106, { worksheetAnswers: [{ key: "final_pitch", label: "x", value: "우산 알림 앱" }], peerReviews: 3 }),
  ]);
  assert.match(s, /^\[앱 주제\] '우산 알림 앱' \(발표 단계 기준/);
  assert.match(s, /\[1문장 근거: 아이디어 발견·구상과 기획\]/);
  assert.match(s, /\[2문장 근거: 구현\]\n  만든 앱 링크 제출/);
  assert.doesNotMatch(s, /secret\.example/);
  // 2026-12-18 교사: 친구 앱 평가는 빼고, 출처가 확인되는 피드백 반영만 싣는다
  assert.match(s, /\[3문장 근거: 피드백 반영\]\n  동료 검토\(친구가 준 의견\)를 보고 고친 것: 버튼을 크게 바꿈/);
  assert.doesNotMatch(s, /친구 앱|평가함|AI 검토를 받음|알림 시간을 고침/);
  // 고친 점 칸에 링크만 붙여 넣었으면 싣지 않고, 링크 주소는 AI 로 보내지 않는다
  const link = summarizeHaiStages([erec(102, { worksheetAnswers: [{ key: "mvp_one", label: "x", value: "날씨 앱" }, { key: "fix3", label: "x", value: "abc-12.my.canva.site/xyz" }, { key: "fix5", label: "x", value: "https://canva.link/abc 글씨를 키움" }] })]);
  assert.doesNotMatch(link, /canva|교사 검토/);
  assert.match(link, /동료 검토\(친구가 준 의견\)를 보고 고친 것: 글씨를 키움/);
  // 고친 기록이 없으면 피드백 덩어리도 없다
  const noFix = summarizeHaiStages([erec(102, { worksheetAnswers: [{ key: "mvp_one", label: "x", value: "날씨 앱" }] }), erec(104, { filled: [{ key: "ai_review", kind: "ai_review", len: 500 }] })]);
  assert.doesNotMatch(noFix, /피드백 반영/);
  // 검사: 친구 앱 평가 문장은 다시 쓰게 한다
  for (const t of ["발표 자료로 앱을 소개하고 친구들의 앱 21개를 꼼꼼히 살펴보며 평가함.", "친구들이 만든 열 개의 앱을 살펴보며 의견을 남기는 평가 활동에 참여함.", "다른 친구들이 만든 11개 앱을 살펴보며 기능과 사용성을 비교 평가함."]) {
    assert.ok(styleIssues(t, { noPeer: true }).some((x) => x.includes("친구 앱")), t);
  }
  assert.deepEqual(styleIssues("동료 검토에서 받은 의견을 반영해 버튼 배치를 바꾸고 글씨를 키워 앱을 수정함.", { noPeer: true }), []);
  assert.deepEqual(styleIssues("발표 슬라이드와 대본으로 앱을 소개하고 게시해 공유함.", { noPeer: true }), []);
  const p = buildCommentPrompt("진로탐색", "요약", false, "", "hai-stage");
  assert.match(p, /친구 앱을 살펴보거나 평가·체험·감상한 활동은 쓰지 않는다/);
  assert.match(p, /동료 검토에서 받은 의견을 반영해 버튼 배치를 바꾸고 글씨를 키워 앱을 수정함/);
});
test("진로탐색 4문장: 최종 앱이 맨 앞, 접은 계획은 빼고, 발표·검토는 기록이 있을 때만", () => {
  const w = (key: string, value: string) => ({ key, label: "x", value });
  // 화 1기 실제 사례 꼴: 기획은 리듬 게임인데 만들기 프롬프트는 에어컨 (접은 계획)
  const base = [
    erec(102, { worksheetAnswers: [w("problem_what", "더워요"), w("mvp_one", "리듬게임"), w("mvp_must1", "노래"), w("mvp_must2", "채보")] }),
    erec(103, { worksheetAnswers: [w("build_prompt", "버튼을누르면에어컨바람이나옴 을(를) 만들어줘. 꼭 필요한 기능은 버튼 이야.")], filled: [{ key: "build_url", kind: "text", len: 30 }] }),
    erec(104, { worksheetAnswers: [w("fix2", "없어요"), w("fix_teacher", "다 고쳤어용")] }),
    erec(106, { worksheetAnswers: [w("final_pitch", "리듬게임"), w("script", "[도입] 안녕하세요. 제가 만든 앱을 소개합니다. 리듬게임 [핵심 기능] 주요 기능은 노래, 채보 입니다.")] }),
  ];
  const s = summarizeHaiStages(base);
  assert.ok(s.indexOf("[최종 앱") >= 0 && s.indexOf("[최종 앱") < s.indexOf("[1문장 근거"), s);
  assert.match(haiFinalAppRef(s), /리듬게임/);
  assert.doesNotMatch(s, /에어컨/);
  assert.match(s, /\[접은 계획\]/);
  assert.match(s, /발견한 불편: 더워요 \(최종 앱과 다른 접은 계획/);
  assert.match(s, /가장 작게 줄인 앱: 리듬게임/);
  // 고친 게 아닌 글('없어요', '다 고쳤어용')은 검토 덩어리가 되지 않는다
  assert.doesNotMatch(s, /피드백 반영/);
  // 발표자 명단도, 받은 평가도 없으면 발표 덩어리가 없다 (대본만으로는 발표했다고 보지 않는다)
  assert.doesNotMatch(s, /발표·공유/);
  assert.match(summarizeHaiStages([...base, erec(107, { presented: true })]), /\[3문장 근거: 발표·공유\]\n {2}발표에서 앱을 소개함/);
  assert.match(summarizeHaiStages([...base, erec(107, { peerReceived: 3 })]), /발표·공유/);
  assert.doesNotMatch(summarizeHaiStages([...base, erec(107, { peerReceived: 2 })]), /발표·공유/);
  // 최종 앱과 같은 이야기면 그대로 싣는다
  const same = summarizeHaiStages([
    erec(103, { worksheetAnswers: [w("build_prompt", "자동으로 사람이 없으면 불이 꺼지는앱 을(를) 만들어줘.")] }),
    erec(106, { worksheetAnswers: [w("final_pitch", "자동으로 사람이 없으면 불이 꺼지는앱")] }),
  ]);
  assert.match(same, /프롬프트: 자동으로 사람이 없으면/);
  assert.doesNotMatch(same, /접은 계획/);
  // 발표 기록이 없으면 최종 앱 덩어리도 접은 계획 판정도 없다
  const plan = summarizeHaiStages([erec(102, { worksheetAnswers: [w("mvp_one", "운세 앱")] }), erec(103, { worksheetAnswers: [w("build_prompt", "시험 범위 앱 을(를) 만들어줘")] })]);
  assert.doesNotMatch(plan, /최종 앱|접은 계획/);
  // 결과의 따옴표 앱 이름이 최종 앱과 다르면 다시 쓴다
  const ref = haiFinalAppRef(s);
  assert.ok(styleIssues("'에어컨 조절 앱'을 기획함.", { appRef: ref }).some((x) => x.includes("최종 앱")));
  assert.deepEqual(styleIssues("'리듬 게임'을 기획함.", { appRef: ref }), []);
  assert.deepEqual(styleIssues("'에어컨 조절 앱'을 기획함.", { appRef: "" }), []);
  // 프롬프트: 4문장 구조와 형식 예시
  const p = buildCommentPrompt("진로탐색", "요약", false, "", "hai-stage");
  assert.match(p, /\(1\) 기획/);
  assert.match(p, /\(4\) 공유·발표/);
  assert.match(p, /접은 계획/);
  assert.match(p, /'섬 탈출 게임'을 기획하고/);
  assert.doesNotMatch(p, /[\u2014\u2013]/);
});
test("선택과목 프롬프트 형식: 주제선택은 영역 형식 + 민감 가드, 진로탐색은 단계 형식", () => {
  const mt = buildCommentPrompt("주제선택 화 2기", "[1문장 근거: 자기 영역]", true, "", "mt-domain");
  assert.match(mt, /\[주제선택 형식\]/);
  assert.match(mt, /\[주의\]/);
  const hai = buildCommentPrompt("진로탐색 목 2기", "[앱 주제] 'x'", false, "", "hai-stage");
  assert.match(hai, /\[진로탐색 형식\]/);
  assert.equal(ELECTIVE_COMMENT_MAX, 450);
});
test("공통 문체 규칙은 세 과목 프롬프트 모두에, 교사 예시는 주제선택에만", () => {
  const mt = buildCommentPrompt("주제선택 화 1기", "요약", true, "", "mt-domain");
  const hai = buildCommentPrompt("진로탐색 화 1기", "요약", false, "", "hai-stage");
  const info = buildCommentPrompt("정보 1반", "요약", false, "", "info-pa");
  for (const p of [mt, hai, info]) {
    assert.match(p, /\[문장 다듬기\]/);
    assert.match(p, /같은 끝맺음 서술어/);
    assert.match(p, /작은따옴표/);
  }
  assert.ok(mt.includes(MT_STYLE_EXAMPLE));
  assert.match(mt, /내용\(활동·작품\)은 절대 옮기지 말고/);
  assert.ok(!hai.includes(MT_STYLE_EXAMPLE) && !info.includes(MT_STYLE_EXAMPLE));
});
test("styleIssues: 같은 끝맺음 반복·나열식·대시를 잡고, 다양한 끝맺음은 통과", () => {
  // 문체 예시는 엄한 기준(주제선택)도 통과해야 한다
  assert.deepEqual(styleIssues(MT_STYLE_EXAMPLE, { strict: true, plain: true }), []);
  // 교사가 지적한 2차 생성 결과: 두 활동을 한 목적어로 묶고, 문장이 길다
  const merged = "디자인 도구로 감정 캐릭터를 표현하고 학교 감정 지도와 상황별 감정 조절 전략을 세우는 활동에 성실히 참여하며 자기 감정을 알아차리고 표현하는 힘을 기름.";
  const m = styleIssues(merged, { strict: true });
  assert.ok(m.some((s) => s.includes("묶었다")));
  assert.ok(m.some((s) => s.includes("문장이 길다")));
  // 느슨한 기준(정보·진로탐색)에서는 이 문장이 걸리지 않는다
  // 압축 이름 검사(감정 지도)는 따로 본다. 여기서는 묶음 검사만 본다.
  assert.deepEqual(styleIssues(merged).filter((s) => !s.includes("명사 나열")), []);
  const good = "감정을 다스리는 방법을 세움. 소중한 덕목을 골라 캘리그래피로 꾸미며 공감하는 법을 배움. 상벌점 규칙을 친구들과 함께 정함. 실패를 노래로 바꾸며 회복탄력성을 키움.";
  assert.deepEqual(styleIssues(good), []);
  const listy = "감정을 표현하고, 지도를 그리고, 전략을 세우며, 친구와 나누고 돌아보며 성실히 참여함. 규칙을 정함.";
  assert.ok(styleIssues(listy).some((s) => s.includes("연결어미")));
  assert.ok(styleIssues("규칙을 정함 \u2014 잘함.").some((s) => s.includes("대시")));
});
test("1인칭: 학생이 쓴 듯한 말은 잡고, 하나의·학급 내·나 전달법·내다 활용은 통과", () => {
  for (const s of ["나의 강점을 찾음.", "AI 추측과 내 마음을 비교함.", "내 경험을 적음.", "이를 나를 돌아보는 글로 씀.", "내가 바라는 행복을 적음.", "'나의 뇌구조'를 그림.", "글을 쓰며 내 생각을 정리함.", "감정을 내 마음과 비교함."]) {
    assert.ok(firstPersonIn(s), s);
  }
  for (const s of ["하나의 작품으로 완성함.", "학급 내 친구들과 나눔.", "수업 내 활동에 참여함.", "학과 내 활동을 살핌.", "나 전달법으로 바꾸어 말함.", "소리가 나는 장치를 만듦.", "시간을 내 연습함.", "제한 시간 내에 끝내 완성함.", "마침내 완성함.", "결과가 나와 기록함.", "안내 문구를 씀.", "동아리 내 역할을 맡음."]) {
    assert.equal(firstPersonIn(s), null, s);
  }
});
test("안전망: '나의'만 '자신의'로, 작품 이름 따옴표는 정보·진로탐색에서 그대로, 주제선택은 바꾼다", () => {
  assert.equal(capComment("나의 강점을 찾음."), "자신의 강점을 찾음.");
  assert.equal(capComment("하나의 작품과 나만의 규칙을 만듦."), "하나의 작품과 자신만의 규칙을 만듦.");
  assert.equal(capComment("나 전달법으로 말함. 내 마음을 봄."), "나 전달법으로 말함. 내 마음을 봄.");
  const app = "'나의 하루 기록' 앱을 만들며 나의 습관을 살핌.";
  assert.equal(capComment(app), "'나의 하루 기록' 앱을 만들며 자신의 습관을 살핌.");
  assert.equal(capComment("'나의 뇌구조 그리기'에 참여함.", 450, { fixQuoted: true }), "'자신의 뇌구조 그리기'에 참여함.");
  assert.equal(observerView("\u2018나의 앱\u2019 나의 글"), "\u2018나의 앱\u2019 자신의 글");
  // 작품 이름 속 1인칭은 느슨한 기준에서만 봐준다
  assert.deepEqual(styleIssues("'나의 하루 기록' 앱을 만듦."), []);
  assert.ok(styleIssues("'나의 뇌구조 그리기'에 참여함.", { strict: true }).some((s) => s.includes("스스로 쓴 듯한")));
});
test("활동 이름에는 1인칭이 없고, '나 전달법'은 남아 있다", () => {
  const names = MT_DOMAINS.flatMap((d) => d.activities.map((a) => a.name));
  for (const n of names) assert.equal(firstPersonIn(n), null, n);
  assert.ok(names.some((n) => n.startsWith("나 전달법")));
});
test("styleIssues: '통해'·'바탕으로' 두 번, '자신의' 두 번, 금지어, 같은 틀 반복", () => {
  const has = (t: string, word: string) => assert.ok(styleIssues(t).some((s) => s.includes(word)), `${word}: ${styleIssues(t)}`);
  has("놀이를 통해 규칙을 배움. 대화를 통해 마음을 나눔.", "통해");
  has("자료를 바탕으로 글을 씀. 의견을 바탕으로 앱을 고침.", "바탕으로");
  has("자신의 강점을 찾고 자신의 마음을 살핌.", "두 번 썼다");
  has("친구와 관계를 도모함.", "도모하다");
  assert.deepEqual(styleIssues("놀이를 통해 규칙을 배움. 자료를 바탕으로 글을 씀."), []);
  // 2026-12-17 교사가 지적한 틀: 문장마다 '활동에서/활동을 통해 ~하며 ~하는 (역량)을 ~함'
  const framed =
    "강점을 찾는 활동에서 장점을 적으며 자신을 이해하는 법을 익힘. 문화 차이를 살피는 활동을 통해 예시를 찾으며 다름을 존중하는 태도를 키움. 규칙을 만드는 활동에서 의견을 내며 함께 지키는 자세를 기름.";
  has(framed, "같은 틀");
  // 2026-12-18 교사가 정한 '[활동] + [한 것] + [역량]' 틀은 여는 말만 다르면 통과한다
  assert.ok(!styleIssues("감정을 그리며 전략을 세움. 글귀를 만들며 덕목을 익힘. 규칙을 정하며 의견을 냄. 노래를 만듦.").some((s) => s.includes("같은 틀")));
});
test("maskNames: 글 속 학번·이름을 가리고, 흔한 낱말은 건드리지 않는다", () => {
  const who = { studentId: "10101", own: "김하늘", others: ["박바다", "김하늘", "이솔"] };
  assert.equal(maskNames("요리사 김하늘 씨가 박바다와 일함. 10101 하늘 씨는", who), "요리사 학생 씨가 친구와 일함. 학생 학생 씨는");
  assert.equal(maskNames("하늘이 맑은 날 1010123 이솔", who), "하늘이 맑은 날 1010123 이솔");
  assert.equal(maskNames("기자 이솔 씨. 이솔씨는 웃음. 바이솔", { own: "이솔" }), "기자 학생 씨. 학생씨는 웃음. 바이솔");
  assert.equal(maskNames("그대로", {}), "그대로");
});
test("담백하게: 과장·평가 꾸밈말은 금지어로 잡고, 긴 문장은 다시 쓰게 한다", () => {
  for (const [t, w] of [
    ["발표 실력이 돋보임.", "돋보임"],
    ["탁월한 감각으로 그림.", "탁월한"],
    ["매우 성실하게 참여함.", "매우"],
    ["한층 성숙한 태도를 보임.", "한층"],
    ["인상적인 노래를 만듦.", "인상적"],
    ["진정성 있는 글을 씀.", "진정성"],
  ]) assert.ok(styleIssues(t).some((s) => s.includes(w)), `${t} -> ${styleIssues(t)}`);
  // 작품 이름 따옴표 안은 정보·진로탐색에서 보지 않는다
  assert.deepEqual(styleIssues("'매우 빠른 알림 앱'을 만듦."), []);
  const long = "쉬는 시간과 점심시간에 학교 곳곳에서 느낀 여러 가지 감정을 떠올려 장소마다 색과 낱말로 정리한 학교 지도를 완성하며 자기 감정을 알아차리는 힘을 기름.";
  assert.ok(long.length > SENTENCE_MAX.strict);
  assert.ok(styleIssues(long, { strict: true }).some((s) => s.includes("문장이 길다")));
  const infoLong = "가속도 센서로 뚜껑의 기울기를 감지하면 LED 화면에 하트 모양과 점수를 띄우고 스피커로 칭찬 멜로디가 울리게 하며 같은 쓰레기를 두 번 세지 않도록 멈춤 시간을 두는 프로그램을 짬.";
  assert.ok(infoLong.length > SENTENCE_MAX.loose);
  assert.ok(styleIssues(infoLong).some((s) => s.includes("70자")));
  // 교사가 든 예문은 통과한다
  assert.deepEqual(styleIssues("관계에서 소중한 덕목으로 신뢰를 골라 캘리그래피로 꾸미며 타인을 존중하는 태도를 보임.", { strict: true }), []);
});
test("프롬프트: 담백한 문장 틀과 평이한 역량 서술을 세 과목 모두에 지시한다", () => {
  for (const f of ["mt-domain", "hai-stage", "info-pa"] as const) {
    const p = buildCommentPrompt("과목", "요약", f === "mt-domain", "", f);
    assert.match(p, /문장 틀: \[무슨 활동에서/);
    assert.match(p, /70자 안팎/);
    assert.match(p, /~하는 태도를 보임, ~하는 방법을 익힘, ~을 이해함, ~을 기름/);
    assert.match(p, /탁월한, 뛰어난, 돋보임/);
  }
});
test("서술 강도: 참여·분량으로 상/중/하를 추정하고, 정보는 우수 점수를 쓴다", () => {
  const r = (written: boolean, filled: { key: string; kind: string; len: number }[] = []) => ({
    lessonNo: 1, title: "t", activityLabels: [], written, reflectionAnswers: [], worksheetAnswers: [], filled,
  });
  const many = Array.from({ length: 70 }, (_, i) => ({ key: `k${i}`, kind: "long", len: 30 }));
  const top = estimateLevel([r(true, many), r(true), r(true), r(true)], "mt");
  assert.equal(top.level, "상");
  assert.match(top.reasons.join(","), /차시 4\/4 참여/);
  assert.equal(estimateLevel([r(true, many.slice(0, 30)), r(true), r(false), r(true)], "mt").level, "중");
  assert.equal(estimateLevel([r(true, many.slice(0, 2)), r(false), r(false), r(false)], "hai").level, "하");
  assert.equal(estimateLevel([], "info").level, "하");
});
test("서술 강도: 수준별 지시와 부정적인 말 검사", () => {
  assert.match(levelLine("상"), /정확하게.*근거를 들어/);
  assert.match(levelLine("중"), /평이하게/);
  assert.match(levelLine("하"), /노력.*부정적인 말은 절대 쓰지 않는다/);
  assert.ok(isLevel("중") && !isLevel("보통") && !isLevel(null));
  assert.ok(styleIssues("발표 준비가 부족함.").some((s) => s.includes("부정적인 말")));
  assert.ok(styleIssues("참여가 소극적이었음.").some((s) => s.includes("부정적인 말")));
  assert.deepEqual(styleIssues("감정을 글로 표현하려고 노력함."), []);
  // 상 학생에게 허용하는 사실형 부사
  assert.deepEqual(styleIssues("근거를 들어 꼼꼼하게 설명함."), []);
});
test("압축 활동 이름: 결과에 나오면 잡고, 요약에는 풀어 쓴 표현이 실린다", () => {
  for (const [t, w] of [
    ["관계 덕목 캘리그래피에서 신뢰를 골라 꾸밈.", "관계 덕목 캘리그래피"],
    ["학교 감정 지도를 완성함.", "감정 지도"],
    ["뇌구조 그리기에 참여함.", "뇌구조 그리기"],
    ["인생 그래프를 그림.", "인생 그래프"],
    ["AI 과의존 자가진단을 함.", "자가진단"],
  ]) assert.ok(styleIssues(t).some((s) => s.includes("명사 나열") && s.includes(w)), `${t} -> ${styleIssues(t)}`);
  // 풀어 쓴 문장과 정보·진로탐색 작품 제목 따옴표는 통과
  assert.deepEqual(styleIssues("관계에서 소중한 덕목 하나를 골라 캘리그래피로 표현함."), []);
  assert.deepEqual(styleIssues("'MVP 알림 앱'을 만듦."), []);
  assert.ok(styleIssues("'관계 덕목 캘리그래피'를 만듦.", { strict: true }).some((s) => s.includes("명사 나열")));
  const s = summarizeMtDomains([{ lessonNo: 1, title: "t", activityLabels: [], written: true, reflectionAnswers: [], worksheetAnswers: [], filled: [{ key: "a4_virtue", kind: "text", len: 20 }] }]);
  assert.match(s, /관계에서 소중한 덕목 하나를 골라 캘리그래피로 표현하기/);
  assert.doesNotMatch(s, /관계 덕목 캘리그래피/);
  for (const d of MT_DOMAINS) for (const a of d.activities) {
    const shown = a.say ?? a.name;
    assert.deepEqual(styleIssues(shown).filter((x) => x.includes("명사 나열")), [], shown);
  }
  assert.match(buildCommentPrompt("과목", "요약", false, "", "hai-stage"), /명사 나열로 쓰지 말고 무엇을 했는지 풀어 쓴다/);
  assert.ok(!MT_STYLE_EXAMPLE.includes("관계 덕목 캘리그래피"));
});
test("쉬운 말: 내용을 앞에, '같은 ~'과 어려운 한자어 역량 금지 (주제선택·진로탐색만)", () => {
  const before = "자신의 강점을 찾아보는 활동에서 수학과 배려심 같은 특성을 스스로 정리하며 자기 이해의 방법을 익힘.";
  const after = "수학, 배려심을 자신의 강점으로 꼽으며 자기를 이해하는 시간을 가짐.";
  const b = styleIssues(before, { strict: true, plain: true });
  assert.ok(b.some((s) => s.includes("같은 특성")), String(b));
  assert.ok(b.some((s) => s.includes("~의 방법을 익힘")), String(b));
  assert.deepEqual(styleIssues(after, { strict: true, plain: true }), []);
  // plain 이 없으면(정보) 이 검사는 하지 않는다
  assert.ok(!styleIssues(before).some((s) => s.includes("같은 특성") || s.includes("한자어")));
  assert.ok(styleIssues("공동체 의식을 기름.", { plain: true }).some((s) => s.includes("한자어")));
  assert.ok(styleIssues("신뢰를 골라 손" + "글씨로 꾸밈.", { plain: true }).some((s) => s.includes("'캘리그래피'로 바꿔라")));
  assert.match(buildCommentPrompt("과목", "요약", true, "", "mt-domain"), /'캘리그래피'로 쓴다/);
  // 찾기·조사 동사 앞 명사형 목적어 (교사 예시)
  for (const t of ["나라마다 손가락의 뜻이 다름을 찾아보며 문화를 이해함.", "규칙이 필요함을 깨달으며 기준을 정함.", "서로 배려하기를 알아보며 대화함.", "감정 표현이 달라짐을 조사하며 비교함."]) {
    assert.ok(styleIssues(t, { plain: true }).some((s) => s.includes("명사형 목적어")), t);
  }
  for (const t of ["같은 손가락이라도 나라마다 다른 뜻을 가지고 있다는 사례를 찾아보며 문화를 이해함.", "친구의 마음을 이해하며 대화함.", "옛이야기를 찾아보며 감정을 살핌.", "나라별 인사법을 조사하며 비교함."]) {
    assert.ok(!styleIssues(t, { plain: true }).some((s) => s.includes("명사형 목적어")), t);
  }
  assert.match(buildCommentPrompt("과목", "요약", true, "", "mt-domain"), /나라마다 다른 뜻을 가지고 있다는 사례를 찾아보며/);
  assert.deepEqual(styleIssues("같은 손가락이라도 나라마다 다른 뜻을 가지고 있다는 사례를 찾아보며 문화를 이해함.", { strict: true, plain: true }), []);
  assert.deepEqual(styleIssues("같은 손을 흔드는 동작이라도 나라마다 뜻이 다른 사례를 찾아보며 다른 관점을 이해함.", { strict: true, plain: true }), []);
  assert.ok(styleIssues("같은 손 흔들기 동작이라도 뜻이 다름.", { plain: true }).some((s) => s.includes("'~기 동작'")));
  assert.ok(styleIssues("엄지 세우기 동작을 조사함.", { plain: true }).some((s) => s.includes("'~기 동작'")));
  assert.ok(styleIssues("끈기 같은 강점을 꼽고 친구라도 도움.", { plain: true }).some((s) => s.includes("'같은 ~'")));
  assert.ok(styleIssues("손동작의 의미가 다름을 스스로 조사하며 비교함.", { plain: true }).some((s) => s.includes("명사형 목적어")));
  // '다르다는 사례' -> '다른 사례', '손짓' -> '손동작' (교사 문장 '가지고 있다는 사례'는 통과)
  assert.ok(styleIssues("같은 손동작이라도 문화마다 뜻이 다르다는 사례를 조사하며 비교함.", { plain: true }).some((s) => s.includes("다른 사례")));
  assert.ok(styleIssues("나라마다 다른 손짓을 찾아보며 비교함.", { plain: true }).some((s) => s.includes("손동작")));
  assert.ok(styleIssues("손가락짓의 뜻을 찾아보며 비교함.", { plain: true }).some((s) => s.includes("손동작")));
  assert.deepEqual(styleIssues("같은 손동작이라도 문화마다 뜻이 다른 사례를 조사하며 다른 관점을 이해함.", { strict: true, plain: true }), []);
  assert.deepEqual(styleIssues("몸짓으로 감정을 표현해 봄.", { plain: true }), []);
  // 명사형 목적어: 뒤 동사와 상관없이 (교사 예시: 안 됨을 배움 -> 안 된다는 사실을 배움)
  for (const t of ["자신의 이익만 좇으면 안 됨을 배움.", "규칙이 필요함을 알게 됨.", "생각이 다를 수 있음을 인정함.", "관계가 좋아짐을 느낌.", "몸짓의 뜻이 다르게 쓰임을 확인함."]) {
    assert.ok(styleIssues(t, { plain: true }).some((s) => s.includes("명사형 목적어")), t);
  }
  for (const t of ["자신의 이익만 좇으면 안 된다는 사실을 배움.", "친구의 마음을 이해함.", "기쁨을 나눔.", "믿음을 쌓음.", "도움을 주고받음.", "게임을 함.", "마음가짐을 다짐.", "편안함을 느낌.", "소중함을 알게 됨.", "슬픔을 표현함.", "배려심과 성실함을 자신의 강점으로 꼽음.", "침착함을 덕목으로 고름.", "수학 시간의 지루함을 덜고자 앱을 기획함.", "다름을 인정하는 태도를 보임."]) {
    assert.ok(!styleIssues(t, { plain: true }).some((s) => s.includes("명사형 목적어")), t);
  }
  assert.match(buildCommentPrompt("과목", "요약", true, "", "mt-domain"), /자신의 이익만 좇으면 안 된다는 사실을 배움/);
  // '같은' 군더더기: 예시·비유형은 모두 잡고, '동일한' 뜻(같은 반, 같은 모둠)은 둔다
  for (const t of ["자리 이동과 같은 구체적인 상황을 들어 기준을 제안함.", "배려와 같은 가치를 골라 꾸밈.", "끈기 같은 강점을 꼽음.", "수학과 배려심 같은 특성을 정리함."]) {
    assert.ok(styleIssues(t, { plain: true }).some((s) => s.includes("'같은 ~'")), t);
  }
  for (const t of ["같은 반 친구들과 규칙을 정함.", "같은 모둠에서 의견을 나눔.", "같은 주제로 발표함."]) {
    assert.deepEqual(styleIssues(t, { plain: true }), [], t);
  }
  // 끝맺음: 시간을 가짐 / 기회를 가짐은 다르고, 시간을 가짐 두 번은 걸린다
  assert.deepEqual(styleIssues("규칙을 정하는 시간을 가짐. 친구 의견을 듣는 기회를 가짐.", { plain: true }), []);
  assert.ok(styleIssues("규칙을 정하는 시간을 가짐. 친구 의견을 듣는 시간을 가짐.", { plain: true }).some((s) => s.includes("시간을 가짐")));
  // 프롬프트: 주제선택·진로탐색에만
  const mt = buildCommentPrompt("과목", "요약", true, "", "mt-domain");
  const hai = buildCommentPrompt("과목", "요약", false, "", "hai-stage");
  const info = buildCommentPrompt("과목", "요약", false, "", "info-pa");
  for (const p of [mt, hai]) assert.match(p, /\[쉬운 말\][\s\S]*문장 맨 앞에 먼저 쓰고/);
  assert.doesNotMatch(info, /\[쉬운 말\]/);
});
test("프롬프트: 관찰자 시점·활동 이름 풀기·같은 틀 금지가 세 과목 모두에 들어간다", () => {
  for (const f of ["mt-domain", "hai-stage", "info-pa"] as const) {
    const p = buildCommentPrompt("과목", "요약", f === "mt-domain", "", f);
    assert.match(p, /'자신의'로 바꾸거나/);
    assert.match(p, /자신의 강점을 찾아보는 활동에서/);
    assert.match(p, /여는 말은 저마다 다르게/);
    assert.match(p, /쓰지 않을 말: [^\n]*여정/);
  }
});
test("mergesActivities: 이름을 바꾼 활동도 머리말로 잡고, '자신의'만으로는 안 걸린다", () => {
  assert.ok(mergesActivities("학교 감정 지도와 자신의 강점을 정리함."));
  assert.ok(mergesActivities("자신의 뇌구조와 인생 그래프를 그림."));
  assert.ok(!mergesActivities("상황별 감정 조절 전략과 자신의 마음을 살핌."));
  assert.ok(!mergesActivities("학교 감정 지도와 자신의 경험을 함께 살핌."));
});
test("mergesActivities: 서로 다른 활동을 '와/과'로 묶으면 잡고, 한 활동 안의 '와/과'는 통과", () => {
  assert.ok(mergesActivities("학교 감정 지도와 상황별 감정 조절 전략을 구체적으로 세우며 다스리는 법을 배움."));
  assert.ok(!mergesActivities("학교 상점과 벌점 규칙을 직접 구상하며 공동체 의식을 형성함."));
  assert.ok(!mergesActivities("갈등 상황에서 양쪽 입장과 바람을 나누어 분석함."));
  // 꾸밈꼴('알아차리고 표현하는')은 엄한 기준의 연결어미로 세지 않는다
  assert.deepEqual(styleIssues("디자인 도구로 감정 캐릭터를 제작하며 자기 감정을 알아차리고 표현하는 힘을 기름.", { strict: true }), []);
  assert.ok(styleIssues("학교 감정 지도를 그리고 자신의 강점을 탐색하며 자기 이해를 넓힘.", { strict: true }).length > 0);
});
test("주제선택 요약: 영역마다 활동 2개까지, 의견형 답 있는 활동이 대표, 끝맺음 후보는 학번마다 순서가 다르다", () => {
  const rec = (filled: { key: string; kind: string; len: number }[], shared: { key: string; value: string }[] = []) => ({
    lessonNo: 1, title: "t", activityLabels: [], written: true, reflectionAnswers: [], worksheetAnswers: [], filled, shared,
  });
  const records = [rec(
    [
      { key: "map_most", kind: "text", len: 200 },
      { key: "map_strategy", kind: "long", len: 150 },
      { key: "heal_color", kind: "text", len: 100 },
      { key: "strength_kw", kind: "text", len: 10 },
    ],
    [{ key: "strength_kw", value: "끈기" }],
  )];
  const a = summarizeMtDomains(records, { seed: "10101" });
  const selfActs = a.split("\n").filter((l) => l.startsWith("  - "));
  assert.equal(selfActs.length, 2);
  assert.match(selfActs[0], /자신의 강점 찾아보기.*\[대표 활동\]/);
  assert.match(a, /학생 의견: 끈기/);
  const endingLine = (s: string) => s.split("\n").at(-1);
  assert.match(endingLine(a) ?? "", /끝맺음 후보/);
  assert.notEqual(endingLine(a), endingLine(summarizeMtDomains(records, { seed: "10202" })));
});

test("진로탐색 도구 이름: 디자인 도구 대신 두 말 중 하나로, 학생마다 고정", () => {
  const src = "AI 디자인 도구에 프롬프트를 입력함. 생성형 AI 도구로 고침. AI 코딩 도구를 씀.";
  const count = { coding: 0, gen: 0 };
  for (let c = 101; c <= 108; c += 1) {
    for (let n = 1; n <= 28; n += 1) {
      const id = String(c * 100 + n);
      const out = varyHaiToolWord(src, id);
      assert.equal(out, varyHaiToolWord(src, id));
      assert.ok(!out.includes("디자인"));
      const coding = out.split("AI 코딩 도구").length - 1;
      const gen = out.split("생성형 AI 도구").length - 1;
      assert.ok((coding === 3 && gen === 0) || (coding === 0 && gen === 3), out);
      if (coding) count.coding += 1;
      else count.gen += 1;
    }
  }
  assert.ok(count.coding > 80 && count.gen > 80, JSON.stringify(count));
  assert.ok(!buildCommentPrompt("진로탐색", "요약", false, "", "hai-stage").includes("AI 디자인 도구"));
  assert.match(buildCommentPrompt("진로탐색", "요약", false, "", "hai-stage"), /'시트'는 '데이터베이스'로 쓴다/);
});

test("진로탐색 쉬운 낱말: 영어·게임 용어를 바꾸고 조사를 맞춘다", () => {
  const cases: [string, string][] = [
    ["발표 슬라이드와 대본을 준비함.", "발표 자료와 대본을 준비함."],
    ["발표 대본과 슬라이드를 준비함.", "발표 대본과 자료를 준비함."],
    ["발표 자료와 슬라이드를 준비함.", "발표 자료를 준비함."],
    ["튜토리얼을 넣고 캡처 기능을 담음.", "사용 방법 안내를 넣고 화면 저장 기능을 담음."],
    ["화면 캡처를 추가함.", "화면 저장을 추가함."],
    ["예약 정보가 캔바 시트에 저장됨.", "예약 정보가 데이터베이스에 저장됨."],
    ["랜덤으로 아이템을 얻고 포인트가 오름.", "무작위로 물건을 얻고 점수가 오름."],
    ["체크리스트와 건강 체크 기능", "점검표와 건강 확인 기능"],
    ["리프팅과 러닝 기록", "공 차올리기와 달리기 기록"],
    ["웹에 배포하고 날씨 데이터가 반영됨.", "인터넷에 배포하고 날씨 정보가 반영됨."],
    ["'캐릭터 생성 디펜스 게임'", "'캐릭터 생성 방어 게임'"],
  ];
  for (const [a, b] of cases) {
    assert.equal(haiEasyWords(a), b);
    assert.equal(haiEasyWords(b), b);
  }
  // 글자만 겹치는 다른 낱말은 그대로
  const keep = "어머니와 주머니, 스타일, 파워포인트, 딥러닝, 데이터베이스, 가이드라인, 웹툰, 프롬프트와 링크, 메뉴 버튼";
  assert.equal(haiEasyWords(keep), keep);
});

test("진로탐색 쉬운 낱말: 문맥을 봐야 하는 말은 다시 쓰게 하고, 다른 과목에는 쓰지 않는다", () => {
  const t = "보스의 패턴 변화를 담은 '보스 전투 게임'을 기획함.";
  assert.ok(styleIssues(t, { easyTerms: true }).some((i) => i.includes("패턴")));
  assert.deepEqual(styleIssues(t), []);
  assert.match(buildCommentPrompt("진로탐색", "요약", false, "", "hai-stage"), /디펜스 -> 방어/);
  assert.ok(!buildCommentPrompt("정보 1반", "요약", false, "", "info-pa").includes("디펜스"));
});

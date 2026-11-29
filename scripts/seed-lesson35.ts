/**
 * 35차시 계획 등록 - 「수행평가 ② (3) 피드백 반영 · 실물 테스트 · 최종 제출」 (2026-11-29 교사 결정).
 *
 *   node --env-file=.env.local scripts/seed-lesson35.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson35.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * ## 흐름 (40분)
 *   대기(타자)·마음 체크인 → ①~④ (33차 그대로) → ⑤ 구현 (34차 그대로) : 34차 선생님 피드백 배너를 보고 고친다 (약 12분)
 *   → ⑥ 실물 테스트 (마이크로비트 v2 에 내려받아 확인, 잘 된 것 · 안 된 것과 고친 것) (약 15분)
 *   → 마무리 (성찰 2문항 → 「선생님께 최종 제출하기」 → 바로 UNO) (약 8분)
 *
 * ## 교사 결정과 고른 것
 *  · 34차와 같은 활동 통(microbit-makecode)·같은 키라 ①~⑤ 답이 그대로 불러와진다.
 *  · 34차 선생님 피드백은 맨 위 배너(접기·펴기, 단계 카드 → 그 단계로 이동). 34차 피드백이 없으면 33차 피드백이 보인다.
 *  · 「선생님께 최종 제출하기」 = 기존 단계 점검 흐름(성찰 제출 + 요청 기록) 그대로, 단추 이름만 바꿨다(submitLabel).
 *    「선생님께 검토 받기」와 단추를 둘 두면 헷갈려서 하나로 합쳤다. 누르면 바로 UNO(instantUnlock).
 *    선생님은 대시보드 단계 검토 보드에서 그대로 피드백을 줄 수 있다.
 *  · 사진 칸 없음. 붙여넣기 차단은 ①~④ · 마무리만(⑤ · ⑥ 은 링크·코드 때문에 연다).
 *
 * ## 새 키
 *  mb35_test_ok · mb35_test_fix · mb35_link(고친 뒤 새 공유 링크, 선택) · mb35_reflect(마무리 성찰 한 벌)
 */

import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

import type { LessonPlan, PhaseContent, WorksheetQuestion } from "../src/lib/types.ts";
import { STEPS33, WORKSHEET33 } from "./lesson33-steps.ts";
import { STEP5 } from "./lesson34-steps.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다. --env-file=.env.local 을 붙였는지 확인하세요.`);
    process.exit(1);
  }
  return value;
}

const app = initializeApp({
  credential: cert({
    projectId: requiredEnv("FIREBASE_PROJECT_ID"),
    clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
    privateKey: requiredEnv("FIREBASE_PRIVATE_KEY")
      .replace(/^["']|["']$/g, "")
      .replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore(app);
db.settings({ ignoreUndefinedProperties: true });

const LESSON_PLANS = "lessonPlans";
const LESSON_NO = 35;
const FORCE = process.argv.includes("--force");
const ACTIVITY_ID = "microbit-makecode";

/* ── ⑥ 실물 테스트 (emotion 단계를 빌려 쓴다) ── */
const STEP6: WorksheetQuestion[] = [
  {
    key: "_mb35_test_note",
    phase: "emotion",
    label: "⑥ 실물 테스트 - 마이크로비트 v2 에서 돌려 보기",
    hint:
      "MakeCode 에서 '다운로드' 를 눌러 USB 로 연결한 마이크로비트에 넣어요.\n" +
      "센서를 직접 건드려 보며 ①~④ 에서 정한 대로 움직이는지 확인해요.\n" +
      "안 되는 곳은 MakeCode 에서 고치고 다시 내려받아 확인해요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "_mb35_link_echo",
    phase: "emotion",
    label: "지금 제출된 공유 링크",
    hint: "",
    kind: "echo",
    echoKeys: [{ key: "mb34_link", label: "⑤ 에 낸 링크" }],
    maxLength: 0,
  },
  {
    key: "mb35_test_ok",
    phase: "emotion",
    label: "잘 된 것 (필수)",
    hint: "실물에서 생각대로 움직인 것을 적어요. 예) 로고를 누르면 소리가 멈췄다",
    kind: "long",
    maxLength: 800,
  },
  {
    key: "mb35_test_fix",
    phase: "emotion",
    label: "안 된 것과 고친 것 (필수)",
    hint: "무엇이 안 됐고 어떻게 고쳤는지 적어요. 다 잘 됐다면 '없음' 이라고 써요.",
    kind: "long",
    maxLength: 800,
  },
  {
    key: "mb35_link",
    phase: "emotion",
    label: "고친 뒤 새 공유 링크 (고쳤을 때만)",
    hint: "코드를 고쳤다면 MakeCode 에서 다시 '공유' 를 눌러 새 링크를 붙여넣어요.",
    kind: "text",
    maxLength: 300,
  },
];

const WORKSHEET: WorksheetQuestion[] = [...WORKSHEET33, ...STEP5, ...STEP6];

function empty(): PhaseContent {
  return { heading: "", body: "", url: "" };
}

const PLAN: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO,
  title: "수행평가 ② (3) 피드백 반영 · 실물 테스트 · 최종 제출",
  moodCheckEnabled: true,
  hideDoneButton: true,

  game: {
    heading: "기다리는 동안 - 파이썬 타자 연습",
    body:
      "수업이 시작되길 기다리는 동안 파이썬 타자 연습을 해 봐요.\n" +
      "아래 단추로 새 탭에서 열려요. 수업이 시작되면 돌아오세요.",
    url: "link:https://python-typing-helper.vercel.app/",
  },
  gameExplainer: empty(),
  // 「선생님께 최종 제출하기」를 누르면 바로 열린다(instantUnlock).
  rewardGame: {
    heading: "최종 제출 완료! 🃏",
    body: "수고했어요. 잠깐 UNO 로 쉬어요. 선생님이 부르면 돌아오세요.",
    url: "https://uno-game-gilt.vercel.app/",
    requires: [],
  },

  progress: empty(),
  assessment: empty(),
  video: empty(),

  reflectionQuestions: [
    "실물 마이크로비트로 테스트해 보니 화면에서와 무엇이 달랐나요?",
    "세 시간 동안 프로젝트를 하며 내가 가장 많이 배운 것은 무엇인가요?",
  ],
  reflectionPublic: false,
  reflectionAnswerKey: "mb35_reflect",

  focusExempt: ["waiting", "worksheet", "emotion"],
  phaseLabels: {
    problem: "① 문제 발견",
    mvp: "② 문제 정의",
    build: "③ 추상화",
    grill: "④ 알고리즘",
    worksheet: "⑤ 구현",
    emotion: "⑥ 실물 테스트",
    reflection: "마무리",
  },
  phaseOrder: ["waiting", "problem", "mvp", "build", "grill", "worksheet", "emotion", "reflection"],
  freeNavigation: false,

  activity: {
    activityId: ACTIVITY_ID,
    places: [],
    year: 2036,
    worksheetIntro: {
      heading: "피지컬 컴퓨팅 프로젝트 ③ 고치고 테스트하고 내기",
      body: "맨 위 선생님 피드백을 보고 고친 뒤, ⑥ 에서 실물로 테스트해요.\n마무리에서 「선생님께 최종 제출하기」를 누르면 끝이에요.",
    },
    worksheet: WORKSHEET,
    galleryEnabled: false,
    sourcesEnabled: false,
    noClipboard: true,
    noClipboardPhases: ["problem", "mvp", "build", "grill", "reflection"],
    stepReview: {
      instantUnlock: true,
      submitLabel: "선생님께 최종 제출하기",
      sentText: "선생님께 최종 제출했어요. 선생님이 수업 뒤에 확인하실 거예요.",
      steps: [
        ...STEPS33,
        {
          phase: "worksheet",
          label: "⑤ 구현",
          fields: [
            { key: "mb34_vibe", label: "바이브 코딩 프롬프트", optional: true },
            { key: "mb34_link", label: "MakeCode 공유 링크", minLines: 1 },
            { key: "mb34_impl", label: "구현·수정 내용", minLines: 1, minChars: 10 },
            { key: "mb34_missed", label: "구현하지 못한 내용", optional: true },
          ],
        },
        {
          phase: "emotion",
          label: "⑥ 실물 테스트",
          fields: [
            { key: "mb35_test_ok", label: "잘 된 것", minLines: 1, minChars: 5 },
            { key: "mb35_test_fix", label: "안 된 것과 고친 것", minLines: 1, minChars: 2 },
            { key: "mb35_link", label: "고친 뒤 새 공유 링크", optional: true },
          ],
        },
      ],
    },
  },
};

async function main(): Promise<void> {
  const found = await db.collection(LESSON_PLANS).where("lessonNo", "==", LESSON_NO).get();
  const mine = found.docs.filter((d) => !(d.data() as { variant?: string }).variant);
  const now = Date.now();
  if (mine.length === 0) {
    const ref = await db.collection(LESSON_PLANS).add({ ...PLAN, createdAt: now, updatedAt: now });
    console.log(`＋ 등록 - ${PLAN.title} (${ref.id})`);
  } else {
    const doc = mine[0];
    await doc.ref.set({ ...PLAN, updatedAt: now, quiz: FieldValue.delete() }, { merge: true });
    await doc.ref.update({ phaseLabels: PLAN.phaseLabels, activity: PLAN.activity });
    console.log(`↻ 갱신 - ${PLAN.title} (${doc.id})`);

    const live = await db
      .collection("classSessions")
      .where("lessonNo", "==", LESSON_NO)
      .where("status", "in", ["scheduled", "active"])
      .get();
    let applied = 0;
    for (const session of live.docs.filter((s) => (s.data() as { lessonPlanId?: string }).lessonPlanId === doc.id)) {
      const joined = await db.collection("attendance").where("sessionId", "==", session.id).limit(1).get();
      if (!joined.empty && !FORCE) {
        console.log(`· ${session.id} - 이미 학생이 들어와 있어 건드리지 않습니다 (--force 로 덮어쓸 수 있습니다)`);
        continue;
      }
      // 내용만 바꾼다 - 상태·단계·되돌아가기·코드·출석은 그대로
      await session.ref.set(
        {
          title: PLAN.title,
          moodCheckEnabled: PLAN.moodCheckEnabled,
          hideDoneButton: PLAN.hideDoneButton,
          game: PLAN.game,
          rewardGame: PLAN.rewardGame,
          assessment: PLAN.assessment,
          reflectionQuestions: PLAN.reflectionQuestions,
          reflectionAnswerKey: PLAN.reflectionAnswerKey,
          focusExempt: PLAN.focusExempt,
          phaseOrder: PLAN.phaseOrder,
        },
        { merge: true },
      );
      await session.ref.update({ phaseLabels: PLAN.phaseLabels, activity: PLAN.activity });
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log("단계: 대기 → 기분 → ①~④ → ⑤ 구현 → ⑥ 실물 테스트 → 마무리(선생님께 최종 제출하기 → 바로 UNO).");
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 등록 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

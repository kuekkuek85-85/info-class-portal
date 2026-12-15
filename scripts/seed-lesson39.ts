/**
 * 39차시 계획 등록 - 「반대항전 - 대표 게임 기록 도전」 (2026-12-16 교사 결정).
 *
 *   node --env-file=.env.local scripts/seed-lesson39.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson39.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * 교사: "오늘부터 정보 수업은 반대항전". 1-4 도 38차를 건너뛰고 1·2·3반과 같은 단계로 한다.
 * 활동 통은 36~38차와 같은 game-upgrade - 대표 게임(37차 투표 결과)과 게임 코드를 그대로 쓴다.
 *
 * ## 흐름 (네 반 모두 같음, 되돌아가기 off)
 *   대기(마음 체크인만, 12/16 교사: 파이썬 타자 링크 제거)
 *   → ① 반대항전 대표 게임 (gallery): 1~4반 대표 게임 전체를 한 목록으로, 학생마다 고정된 무작위 차례
 *      (12/16 교사 "반별로 구분하지 말고 랜덤으로 섞어서", galleryAllClasses). 반 표시 없음, 맨 위에 반대항전 순위판
 *   → ② 마무리 성찰
 *
 * 점수: 대표 게임은 포털이 교사 편집본(src/lib/contest-hooks.ts, 학생 원본 그대로)으로 내보내 게임이 끝나면
 * 점수가 저절로 올라간다(연습 기록 practiceBest, 사람마다 최고 기록). 반별 순위는 게임마다 반 최고 기록 순위를
 * 1위 4점 ~ 4위 1점으로 더한다(class-rank.ts). 만든 학생 기록은 그 게임에서 빠진다.
 * 대기 = 마음 체크인만(타자 링크 없음). 성찰 보상 게임(rewardGame)은 두지 않는다 - 수업 자체가 게임이다.
 */

import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

import type { LessonPhase, LessonPlan, PhaseContent, WorksheetQuestion } from "../src/lib/types.ts";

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

const LESSON_NO = 39;
const FORCE = process.argv.includes("--force");
/**
 * 휴대폰 수업(12/17 목·12/18 금)용: --phone 이면 안내에 휴대폰 조작 한 줄을 더한다. PC 수업(12/16)에는 붙이지 않는다.
 * 터치 버튼은 터치 화면에서만 뜬다(contest-hooks.ts). 휴대폰 날 세션을 연 뒤 seed-lesson39.ts --phone 으로 맞춘다.
 */
const PHONE = process.argv.includes("--phone");
export const PHONE_INTRO_39 = "휴대폰에서는 게임 화면 밑에 생기는 ◀ ▶ 같은 버튼을 눌러 조작해요.";
const ACTIVITY_ID = "game-upgrade";

const Q = (q: Partial<WorksheetQuestion> & Pick<WorksheetQuestion, "key" | "phase" | "label" | "kind">): WorksheetQuestion =>
  ({ hint: "", maxLength: 0, ...q }) as WorksheetQuestion;

export const PHASE_ORDER_39: LessonPhase[] = ["waiting", "gallery", "reflection"];
export const PHASE_LABELS_39: Partial<Record<LessonPhase, string>> = {
  gallery: "① 반대항전 대표 게임",
  reflection: "② 마무리",
};

/*
 * 게임 보기 카드(CardNews)는 활동지 문항으로 칸(게임 이름·소개·실행 단추)을 그린다. 그래서 감상 단계 문항으로 둔다
 * (감상 전용 단계라 학생에게 활동지로는 안 뜨고, 교사 ① 단추가 생긴다). 38차 1-1 4교시와 같은 방식.
 */
const WORKSHEET: WorksheetQuestion[] = [
  Q({ key: "gu36_title", phase: "gallery", label: "게임 이름", kind: "text", maxLength: 40 }),
  Q({ key: "gu36_howto", phase: "gallery", label: "게임 소개", kind: "text", maxLength: 150 }),
  Q({ key: "gu36_html", phase: "gallery", label: "게임", kind: "html_play", htmlFromVibeKey: "gu36_vibe", maxLength: 120000 }),
];

function empty(): PhaseContent {
  return { heading: "", body: "", url: "" };
}

export const PLAN_39: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO,
  title: "반대항전 - 대표 게임 기록 도전",
  moodCheckEnabled: true,
  hideDoneButton: true,

  // 12/16 교사: "오늘 세션부터는 대기할 때 파이썬 타자 게임 하이퍼링크는 제거". url 이 비면 학생 화면은
  // 마음 체크인 뒤 「잠시만 기다려 주세요」만 뜬다 (lesson/page.tsx)
  game: { heading: "", body: "", url: "" },
  gameExplainer: empty(),
  progress: empty(),
  assessment: empty(),
  video: empty(),

  reflectionQuestions: ["오늘 반대항전에서 가장 어려웠던 게임과, 기록을 올리려고 쓴 나만의 방법을 적어요"],
  strictPhaseOrder: true,
  reflectionPublic: false,
  reflectionAnswerKey: "gu39_reflect",

  // 게임은 새 탭으로 열린다 - 대기·① 모두 창을 오간다
  focusExempt: ["waiting", "gallery"],
  phaseLabels: PHASE_LABELS_39,
  phaseOrder: PHASE_ORDER_39,
  freeNavigation: false,

  activity: {
    activityId: ACTIVITY_ID,
    places: [],
    year: 2036,
    worksheet: WORKSHEET,
    sourcesEnabled: false,

    // ① 1~4반 대표 게임 전체, 학생마다 고정된 무작위 차례. 만든 사람·반은 숨기고 게임 이름만
    galleryEnabled: true,
    galleryOnly: true,
    galleryVoteCandidates: true,
    galleryAssignedOnly: true,
    galleryShowMore: true,
    galleryNoAssign: true,
    galleryAllClasses: true,
    // 12/16 교사: "게임하고 나서 피드백 쓰는 칸은 삭제, 반응도 삭제" (점수 자동 저장은 그대로)
    galleryNoFeedback: true,
    peerCount: 2,
    galleryNoun: "게임",
    galleryTabLabel: "반대항전 대표 게임",
    galleryShowStudentId: false,
    galleryNumberKey: "gu36_title",
    galleryAnswerKeys: ["gu36_title", "gu36_howto", "gu36_html"],
    galleryAnswerLabels: { gu36_title: "게임", gu36_howto: "소개", gu36_html: "해 보기" },
    // 12/16 교사: 오늘은 PC 수업이라 휴대폰 안내 문장은 뺀다 (휴대폰 수업 날 따로 넣는다)
    galleryIntro: PHONE ? `게임이 끝나면 점수가 저절로 올라가요.\n${PHONE_INTRO_39}` : "게임이 끝나면 점수가 저절로 올라가요.",
    feedbackShowAuthor: false,
    feedbackNotice: "피드백은 이름 없이 전달돼요.",
    feedbackPrompts: {
      found: { label: "피드백", placeholder: "오류나 더 좋아질 점을 적어 주세요" },
      question: { label: "", placeholder: "" },
    },

    // 대표 게임을 읽는 설정 (37차 투표 결과). 39차에는 투표 칸이 없어 투표는 열리지 않는다
    gameVote: {
      criterion: "재미있고, 다른 반과 겨루기 좋은 게임에 투표해요 (점수가 나오는 게임으로)",
      votesPerStudent: 3,
      topN: 5,
      allowSelf: false,
      htmlKey: "gu36_html",
      titleKey: "gu36_title",
    },
  },
};

async function main(): Promise<void> {
  const found = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO).get();
  const mine = found.docs.filter((d) => !(d.data() as { variant?: string }).variant);
  const now = Date.now();
  if (mine.length === 0) {
    const ref = await db.collection("lessonPlans").add({ ...PLAN_39, createdAt: now, updatedAt: now });
    console.log(`＋ 등록 - ${PLAN_39.title} (${ref.id})`);
  } else {
    const doc = mine[0];
    await doc.ref.set({ ...PLAN_39, updatedAt: now, quiz: FieldValue.delete() }, { merge: true });
    await doc.ref.update({ phaseLabels: PLAN_39.phaseLabels, activity: PLAN_39.activity });
    console.log(`↻ 갱신 - ${PLAN_39.title} (${doc.id})`);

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
      // status·phase·freeNavigation·출석·마음 체크인 여부·승인 모드는 건드리지 않는다
      await session.ref.set(
        {
          title: PLAN_39.title,
          hideDoneButton: PLAN_39.hideDoneButton,
          game: { ...PLAN_39.game, topLinks: [] },
          rewardGame: null,
          reflectionQuestions: PLAN_39.reflectionQuestions,
          reflectionAnswerKey: PLAN_39.reflectionAnswerKey,
          focusExempt: PLAN_39.focusExempt,
          phaseOrder: PLAN_39.phaseOrder,
          strictPhaseOrder: true,
        },
        { merge: true },
      );
      await session.ref.update({ phaseLabels: PLAN_39.phaseLabels, activity: PLAN_39.activity });
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log("단계: 대기 → 기분 → ① 반대항전 대표 게임(1~4반 섞어서) → ② 마무리");
  process.exit(0);
}

if (process.argv[1]?.endsWith("seed-lesson39.ts")) {
  main().catch((error: unknown) => {
    console.error("✗ 실패:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
}

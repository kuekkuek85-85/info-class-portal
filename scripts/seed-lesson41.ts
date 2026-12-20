/**
 * 41차시 계획 등록 - 「친구들의 게임 해 보기와 투표」 (2026-12-21 월, 1-2 · 1-3, PC, 35분 수업).
 *
 *   node --env-file=.env.local scripts/seed-lesson41.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson41.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * 교사(12/19): "대표게임이 아닌 1~4반 모든 게임들을 익명으로 해보고 또 투표. 5개씩 뽑아서,
 * 2반 3반 투표 다 합쳐서 총 20개 뽑아서 그걸로." 뽑힌 20편은 12/23(수) 휴대폰 수업에서 네 반이 쓴다.
 *
 * ## 흐름 (35분, 되돌아가기 off, 성찰 없음)
 *   대기(마음 체크인만) 5분 → ① 게임 해 보기 22분 → ② 투표 5분 → ③ 정리 3분
 *
 * ## 바꾸기 쉬운 값 (EXPLORE_41)
 *   뽑는 수·묶는 방법은 settings (topPerClass, groupBy). 수업 중에는 대시보드 패널에서 바로 바꾼다.
 *   패널에서 한 번이라도 바꾸면 그 값(exploreBundles)이 여기 값보다 먼저다.
 *
 * ## 기존 기록 보호
 *   활동 통이 game-explore 로 따로이고 감상(gallery)이 꺼져 있어 반대항전 점수·피드백 길이 열리지 않는다.
 *   표는 exploreVotes 에만 저장한다. 37차 투표 결과(gameVoteResults)는 대표 게임을 가려내는 데 읽기만 한다.
 */

import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

import type { ExploreVoteConfig, LessonPhase, LessonPlan, PhaseContent, WorksheetQuestion } from "../src/lib/types.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다. --env-file=.env.local 을 붙였는지 확인하세요.`);
    process.exit(1);
  }
  return value;
}

const LESSON_NO = 41;
const FORCE = process.argv.includes("--force");

const Q = (q: Partial<WorksheetQuestion> & Pick<WorksheetQuestion, "key" | "phase" | "label" | "kind">): WorksheetQuestion =>
  ({ hint: "", maxLength: 0, ...q }) as WorksheetQuestion;

const PHASE_ORDER: LessonPhase[] = ["waiting", "mvp", "build", "wrapmap"];
const PHASE_LABELS: Partial<Record<LessonPhase, string>> = {
  mvp: "① 게임 해 보기",
  build: "② 투표 결과",
  wrapmap: "③ 정리",
};

export const EXPLORE_41: ExploreVoteConfig = {
  bundleId: "explore-2026-12-21",
  sourceActivityId: "game-upgrade",
  htmlKey: "gu36_html",
  titleKey: "gu36_title",
  introKey: "gu36_howto",
  vibeKey: "gu36_vibe",
  classes: [1, 2, 3, 4],
  voterClasses: [2, 3],
  minHtmlLength: 200,
  assignCount: 6,
  moreCount: 3,
  votesPerStudent: 3,
  reasonMaxLength: 60,
  settings: {
    groupBy: "class",
    topPerClass: 5,
    topTotal: 20,
    sortBy: "votes",
    // 12/19 로컬 점검에서 실행이 안 된 게임 2편. 패널에서 되돌릴 수 있다 (학생 원본은 그대로)
    excludedIds: [
      "game-upgrade__10213", // 잠긴 칸에서 localStorage 오류로 시작 안 됨 (38차에도 교사가 뺀 게임)
      "game-upgrade__10224", // 시작하면 검은 화면 (열자마자 그리기 반복이 오류로 멈춤)
    ],
  },
};

function empty(): PhaseContent {
  return { heading: "", body: "", url: "" };
}

export const PLAN_41: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO,
  title: "친구들의 게임 해 보기와 투표",
  moodCheckEnabled: true,
  hideDoneButton: true,
  game: empty(),
  gameExplainer: empty(),
  progress: empty(),
  assessment: empty(),
  video: empty(),
  reflectionQuestions: [],
  reflectionPublic: false,
  strictPhaseOrder: true,
  // 게임이 새 탭으로 열린다
  focusExempt: ["waiting", "mvp", "build", "wrapmap"],
  phaseLabels: PHASE_LABELS,
  phaseOrder: PHASE_ORDER,
  freeNavigation: false,
  activity: {
    activityId: "game-explore",
    places: [],
    year: 2036,
    sourcesEnabled: false,
    galleryEnabled: false,
    worksheetTabLabel: "게임 투표",
    exploreVote: EXPLORE_41,
    worksheet: [
      Q({ key: "_ge41_play", phase: "mvp", label: "친구들이 만든 게임이에요. 해 보고 좋은 게임은 모두 골라요.", kind: "explore_play" }),
      Q({ key: "_ge41_vote", phase: "build", label: "두 반이 고른 게임 순위예요.", kind: "explore_vote" }),
      Q({ key: "_ge41_sum", phase: "wrapmap", label: "오늘 내가 고른 게임이에요.", kind: "explore_summary" }),
    ],
  },
};

async function main(): Promise<void> {
  const app = initializeApp(
    {
      credential: cert({
        projectId: requiredEnv("FIREBASE_PROJECT_ID"),
        clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
        privateKey: requiredEnv("FIREBASE_PRIVATE_KEY")
          .replace(/^["']|["']$/g, "")
          .replace(/\\n/g, "\n"),
      }),
    },
    "seed-lesson41",
  );
  const db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });

  const found = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO).get();
  const mine = found.docs.filter((d) => !(d.data() as { variant?: string }).variant);
  const now = Date.now();
  if (mine.length === 0) {
    const ref = await db.collection("lessonPlans").add({ ...PLAN_41, createdAt: now, updatedAt: now });
    console.log(`＋ 등록 - ${PLAN_41.title} (${ref.id})`);
  } else {
    const doc = mine[0];
    await doc.ref.set({ ...PLAN_41, updatedAt: now, quiz: FieldValue.delete() }, { merge: true });
    await doc.ref.update({ phaseLabels: PLAN_41.phaseLabels, activity: PLAN_41.activity });
    console.log(`↻ 갱신 - ${PLAN_41.title} (${doc.id})`);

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
      // status·phase·freeNavigation·출석·마음 체크인 여부는 건드리지 않는다
      await session.ref.update({
        title: PLAN_41.title,
        hideDoneButton: PLAN_41.hideDoneButton,
        game: PLAN_41.game,
        rewardGame: null,
        reflectionQuestions: PLAN_41.reflectionQuestions,
        focusExempt: PLAN_41.focusExempt,
        phaseOrder: PLAN_41.phaseOrder,
        phaseLabels: PLAN_41.phaseLabels,
        strictPhaseOrder: true,
        activity: PLAN_41.activity,
      });
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log("단계: 대기(마음 체크인) → ① 게임 해 보기 → ② 투표 → ③ 정리");
  process.exit(0);
}

if (process.argv[1]?.endsWith("seed-lesson41.ts")) {
  main().catch((error: unknown) => {
    console.error("✗ 실패:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
}

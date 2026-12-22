/**
 * 42차시 계획 등록 - 「2차 반대항전」 (2026-12-23 수, 네 반, 휴대폰, 35분 수업).
 *
 *   node --env-file=.env.local scripts/seed-lesson42.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson42.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * 교사(12/22): 41차(12/21) 투표 결과에서 만든 반마다 상위 5위(동점이면 모두)를 네 반이 휴대폰으로 하며 겨룬다.
 * 점수 매기기는 1차 반대항전과 같다(class-rank.ts): 게임마다 네 반 전체 1~10등에 10~1점,
 * 만든 학생과 30번 제외, 학급 총합 = 개인점수 합. 기록은 1차와 섞지 않고 contestRoundScores 에만 쓴다.
 *
 * ## 흐름 (35분, 되돌아가기 off, 성찰 없음)
 *   대기(마음 체크인만) 3분 → ① 2차 반대항전 28분 → ② 결과 4분
 *
 * ## 바꾸기 쉬운 값
 *   GAME_SET 하나로 게임 목록을 고른다.
 *    - "top21"  : 41차 규칙(표 수, 같으면 해 본 사람 대비 득표율, 그래도 같으면 함께) - 21편 (12/22 기본)
 *    - "votes29": 표 수만 같으면 모두 포함 - 29편
 *   바꾼 뒤 이 스크립트를 다시 돌리면 아직 아무도 안 들어온 12/23 수업에 반영된다.
 *   휴대폰 맞춤·점수 보내기는 src/lib/contest-round-hooks.ts (29편 쪽 추가 8편은 아직 맞춤이 없다).
 */

import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

import type { ContestRoundConfig, LessonPhase, LessonPlan, PhaseContent, WorksheetQuestion } from "../src/lib/types.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다. --env-file=.env.local 을 붙였는지 확인하세요.`);
    process.exit(1);
  }
  return value;
}

const LESSON_NO = 42;
const FORCE = process.argv.includes("--force");

const g = (...ids: number[]) => ids.map((id) => `game-upgrade__${id}`);

/** 41차 투표 결과 (exploreVotes, 묶음 explore-2026-12-21, 12/22 읽기) */
export const GAME_SETS = {
  top21: [
    ...g(10109, 10116, 10120, 10125, 10111, 10115), // 1반 게임 (10109 3표, 나머지 1표)
    ...g(10223, 10209, 10217, 10214, 10216), // 2반 게임 (2·2·2·1·1표)
    ...g(10319, 10306, 10307, 10315, 10305), // 3반 게임 (3·1·1·1·1표)
    ...g(10422, 10425, 10405, 10403, 10402), // 4반 게임 (3·2·2·1·1표)
  ],
  votes29: [
    ...g(10109, 10116, 10120, 10125, 10111, 10115, 10117),
    ...g(10223, 10209, 10217, 10214, 10216, 10215, 10220, 10228, 10212, 10202, 10203),
    ...g(10319, 10306, 10307, 10315, 10305, 10309),
    ...g(10422, 10425, 10405, 10403, 10402),
  ],
} as const;
const GAME_SET: keyof typeof GAME_SETS = "top21";

export const ROUND_42: ContestRoundConfig = {
  roundId: "contest-2",
  sourceActivityId: "game-upgrade",
  htmlKey: "gu36_html",
  titleKey: "gu36_title",
  introKey: "gu36_howto",
  vibeKey: "gu36_vibe",
  // 41차와 같게 두어 게임 번호(N번)가 41차 화면과 같다
  classes: [1, 2, 3, 4],
  minHtmlLength: 200,
  gameIds: [...GAME_SETS[GAME_SET]],
  // 12/22 교사: "이강선 -> 이oo" (제목 1곳, 소개 1곳. 게임 코드 안에는 없다)
  replaceText: [{ artifactId: "game-upgrade__10217", from: "이강선", to: "이oo" }],
};

const Q = (q: Partial<WorksheetQuestion> & Pick<WorksheetQuestion, "key" | "phase" | "label" | "kind">): WorksheetQuestion =>
  ({ hint: "", maxLength: 0, ...q }) as WorksheetQuestion;

const PHASE_ORDER: LessonPhase[] = ["waiting", "mvp", "wrapmap"];
const PHASE_LABELS: Partial<Record<LessonPhase, string>> = {
  mvp: "① 2차 반대항전",
  wrapmap: "② 결과",
};

function empty(): PhaseContent {
  return { heading: "", body: "", url: "" };
}

export const PLAN_42: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO,
  title: "2차 반대항전",
  moodCheckEnabled: true,
  hideDoneButton: true,
  // 대기 = 마음 체크인 뒤 「잠시만 기다려 주세요」만 (12/16 교사 표준)
  game: empty(),
  gameExplainer: empty(),
  progress: empty(),
  assessment: empty(),
  video: empty(),
  reflectionQuestions: [],
  reflectionPublic: false,
  strictPhaseOrder: true,
  // 게임이 새 탭으로 열린다
  focusExempt: ["waiting", "mvp", "wrapmap"],
  phaseLabels: PHASE_LABELS,
  phaseOrder: PHASE_ORDER,
  freeNavigation: false,
  activity: {
    // 1차 반대항전(game-upgrade 감상·점수)과 다른 통. 감상이 꺼져 있어 1차 기록 길이 열리지 않는다
    activityId: "game-contest2",
    places: [],
    year: 2036,
    sourcesEnabled: false,
    galleryEnabled: false,
    worksheetTabLabel: "2차 반대항전",
    contestRound: ROUND_42,
    worksheet: [
      Q({ key: "_gc42_play", phase: "mvp", label: "1~4반이 뽑은 게임으로 겨루는 2차 반대항전이에요.", kind: "contest_play" }),
      Q({ key: "_gc42_result", phase: "wrapmap", label: "2차 반대항전 결과예요.", kind: "contest_result" }),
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
    "seed-lesson42",
  );
  const db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });

  const found = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO).get();
  const mine = found.docs.filter((d) => !(d.data() as { variant?: string }).variant);
  const now = Date.now();
  if (mine.length === 0) {
    const ref = await db.collection("lessonPlans").add({ ...PLAN_42, createdAt: now, updatedAt: now });
    console.log(`＋ 등록 - ${PLAN_42.title} (${ref.id})`);
  } else {
    const doc = mine[0];
    await doc.ref.set({ ...PLAN_42, updatedAt: now, quiz: FieldValue.delete() }, { merge: true });
    await doc.ref.update({ phaseLabels: PLAN_42.phaseLabels, activity: PLAN_42.activity });
    console.log(`↻ 갱신 - ${PLAN_42.title} (${doc.id})`);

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
        title: PLAN_42.title,
        hideDoneButton: PLAN_42.hideDoneButton,
        game: PLAN_42.game,
        rewardGame: null,
        reflectionQuestions: PLAN_42.reflectionQuestions,
        focusExempt: PLAN_42.focusExempt,
        phaseOrder: PLAN_42.phaseOrder,
        phaseLabels: PLAN_42.phaseLabels,
        strictPhaseOrder: true,
        activity: PLAN_42.activity,
      });
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log(`단계: 대기(마음 체크인) → ① 2차 반대항전 → ② 결과 · 게임 ${ROUND_42.gameIds.length}편 (${GAME_SET})`);
  process.exit(0);
}

if (process.argv[1]?.endsWith("seed-lesson42.ts")) {
  main().catch((error: unknown) => {
    console.error("✗ 실패:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
}

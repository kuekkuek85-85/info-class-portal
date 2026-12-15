/**
 * 12/18(금) 정보과 수업 열기 - 40차 「반대항전 - 휴대폰으로 기록 도전」(seed-lesson40.ts).
 *
 *   node --env-file=.env.local scripts/open-info-1218.ts [날짜]
 *
 * 시간표(교사): 3교시 1-3 · 4교시 1-2 · 5교시 1-1 (휴대폰 수업, 12/17 1-4 와 같은 40차). 대기 → ① 반대항전 대표 게임(안 해 본 게임 먼저) → ② 마무리.
 * 안내에 휴대폰 조작 한 줄, 아직 안 해 본 게임이 위로 (galleryUnplayedFirst). 계획은 seed-lesson40.ts 가 먼저.
 * · 12/16(39차) 1-1·1-2·1-3 세션이 남아 있어도 여기서 닫지 않는다(교사가 대시보드에서 마침).
 * · 같은 날 진로탐색·주제선택 수업도 열린다. 코드는 날짜별 codeReservations 로 잡아 겹치지 않는다.
 * · 피드백 승인 모드 켬, 되돌아가기 끔, 성찰 보상 게임 없음(수업 자체가 게임).
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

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

const DATE = process.argv[2] ?? "2026-12-18";
const LESSON_NO = 40;
const PLAN_LIST: { period: number; classNo: number; moodCheck: boolean }[] = [
  { period: 3, classNo: 3, moodCheck: true },
  { period: 4, classNo: 2, moodCheck: true },
  { period: 5, classNo: 1, moodCheck: true },

];

async function pickCode(taken: Set<string>): Promise<string> {
  for (let n = 10; n <= 99; n += 1) {
    const code = String(n);
    if (taken.has(code)) continue;
    try {
      await db.collection("codeReservations").doc(`${DATE}__${code}`).create({ date: DATE, code, createdAt: Date.now() });
      taken.add(code);
      return code;
    } catch {
      taken.add(code);
    }
  }
  throw new Error("남은 코드가 없습니다.");
}

async function main(): Promise<void> {
  const plans = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO).get();
  const plan = plans.docs.find((d) => !(d.data() as { variant?: string }).variant);
  if (!plan) {
    console.error(`✗ ${LESSON_NO}차시 계획이 없습니다. seed-lesson40.ts 를 먼저 돌리세요.`);
    process.exit(1);
  }
  const p = plan.data() as Record<string, unknown>;

  const live = await db.collection("classSessions").where("status", "in", ["scheduled", "active"]).get();
  const taken = new Set(live.docs.map((d) => String((d.data() as { code?: string }).code ?? "")));

  for (const { period, classNo, moodCheck } of PLAN_LIST) {
    const sessionId = `${DATE}__${period}__${classNo}`;
    const existing = await db.collection("classSessions").doc(sessionId).get();
    if (existing.exists) {
      const s = existing.data() as { code: string; status: string; lessonNo: number };
      console.log(`· 이미 있음  ${period}교시 ${classNo}반 - ${s.lessonNo}차시 코드 ${s.code} (${s.status})`);
      continue;
    }
    const code = await pickCode(taken);
    await db.collection("classSessions").doc(sessionId).set({
      lessonPlanId: plan.id,
      lessonNo: LESSON_NO,
      title: p.title,
      classNo,
      date: DATE,
      period,
      code,
      status: "scheduled",
      phase: "waiting",
      rehearsal: false,
      teacherNote: "",
      startedAt: null,
      endedAt: null,
      createdAt: Date.now(),
      activity: p.activity,
      moodCheckEnabled: moodCheck && p.moodCheckEnabled !== false,
      hideDoneButton: p.hideDoneButton ?? false,
      game: p.game,
      gameExplainer: p.gameExplainer,
      // 성찰 보상 게임 없음 (수업 자체가 게임)
      rewardGame: null,
      progress: p.progress,
      assessment: p.assessment,
      video: p.video,
      videoPrompts: [],
      reflectionQuestions: p.reflectionQuestions,
      reflectionPublic: p.reflectionPublic,
      reflectionAnswerKey: p.reflectionAnswerKey ?? undefined,
      phaseOrder: p.phaseOrder,
      phaseLabels: p.phaseLabels,
      strictPhaseOrder: true,
      focusExempt: p.focusExempt ?? [],
      // 되돌아가기는 기본 off (교사 표준). 수업 중 교사가 필요하면 켠다.
      freeNavigation: false,
      // 피드백은 교사 승인 후 전달 (38차와 같이). 대시보드에서 끌 수 있다
      feedbackApproval: true,
    });
    const back = (await db.collection("classSessions").doc(sessionId).get()).data() as Record<string, unknown> | undefined;
    if (!back?.code || !back?.activity || !(back.phaseOrder as unknown[])?.length || back.feedbackApproval !== true) {
      console.error(`✗ ${period}교시 ${classNo}반 문서가 제대로 안 써졌습니다 (code/activity/phaseOrder/feedbackApproval).`);
      process.exit(1);
    }
    const labels = back.phaseLabels as Record<string, string>;
    console.log(
      `✓ ${sessionId} - ${LESSON_NO}차시 수업 코드 ${back.code} · 마음 체크인 ${back.moodCheckEnabled ? "켬" : "끔"} · 승인 모드 켬\n` +
        `  단계: ${(back.phaseOrder as string[]).map((ph) => labels[ph] ?? ph).join(" → ")}`,
    );
  }

  console.log(`\n${DATE} 준비됐습니다. 상태 scheduled - 교사 화면에서 시작하세요.`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

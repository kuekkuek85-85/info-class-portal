/**
 * 12/23(수) 정보과 수업 준비 - 42차 「2차 반대항전」(seed-lesson42.ts).
 *
 *   node --env-file=.env.local scripts/open-info-1223.ts [날짜]
 *
 * 시간표(교사 12/22): 2교시 1-4 · 3교시 1-2 · 5교시 1-1 · 6교시 1-3 (휴대폰, 35분 수업). 네 반 기록이 한 순위로 모인다.
 * 상태는 scheduled 로만 만든다 - 교사가 대시보드에서 시작한다. 계획은 seed-lesson42.ts 가 먼저.
 * 이미 있는 세션은 건드리지 않는다.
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

const DATE = process.argv[2] ?? "2026-12-23";
const LESSON_NO = 42;
const PLAN_LIST: { period: number; classNo: number }[] = [
  { period: 2, classNo: 4 },
  { period: 3, classNo: 2 },
  { period: 5, classNo: 1 },
  // 1-3 은 12/22(화) 3교시로 옮겨 이미 열었다 (세션 2026-12-22__3__3, 코드 15). 여기서 다시 만들지 않는다
];

async function pickCode(taken: Set<string>): Promise<string> {
  for (let n = 10; n <= 99; n += 1) {
    const code = String(n);
    if (taken.has(code)) continue;
    taken.add(code);
    try {
      await db.collection("codeReservations").doc(`${DATE}__${code}`).create({ date: DATE, code, createdAt: Date.now() });
      return code;
    } catch {
      // 이미 잡힌 코드. 다음 번호로
    }
  }
  throw new Error("남은 코드가 없습니다.");
}

async function main(): Promise<void> {
  const plans = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO).get();
  const plan = plans.docs.find((d) => !(d.data() as { variant?: string }).variant);
  if (!plan) {
    console.error(`✗ ${LESSON_NO}차시 계획이 없습니다. seed-lesson42.ts 를 먼저 돌리세요.`);
    process.exit(1);
  }
  const p = plan.data() as Record<string, unknown>;

  const live = await db.collection("classSessions").where("status", "in", ["scheduled", "active"]).get();
  const taken = new Set(live.docs.map((d) => String((d.data() as { code?: string }).code ?? "")));

  for (const { period, classNo } of PLAN_LIST) {
    const ref = db.collection("classSessions").doc(`${DATE}__${period}__${classNo}`);
    const existing = await ref.get();
    if (existing.exists) {
      const s = existing.data() as { code: string; status: string; lessonNo: number };
      console.log(`· 이미 있음  ${period}교시 ${classNo}반 - ${s.lessonNo}차시 코드 ${s.code} (${s.status})`);
      continue;
    }
    await ref.create({
      lessonPlanId: plan.id,
      lessonNo: LESSON_NO,
      title: p.title,
      classNo,
      date: DATE,
      period,
      code: await pickCode(taken),
      status: "scheduled",
      phase: "waiting",
      rehearsal: false,
      teacherNote: "",
      startedAt: null,
      endedAt: null,
      createdAt: Date.now(),
      activity: p.activity,
      moodCheckEnabled: true,
      hideDoneButton: p.hideDoneButton ?? false,
      game: p.game,
      gameExplainer: p.gameExplainer,
      // 성찰 단계와 보상 게임 없음 (수업 자체가 게임)
      rewardGame: null,
      progress: p.progress,
      assessment: p.assessment,
      video: p.video,
      videoPrompts: [],
      reflectionQuestions: p.reflectionQuestions,
      reflectionPublic: p.reflectionPublic,
      phaseOrder: p.phaseOrder,
      phaseLabels: p.phaseLabels,
      strictPhaseOrder: true,
      focusExempt: p.focusExempt ?? [],
      // 되돌아가기는 기본 off (교사 표준)
      freeNavigation: false,
    });
    const back = (await ref.get()).data() as Record<string, unknown> | undefined;
    const activity = back?.activity as { contestRound?: { roundId?: string; gameIds?: string[] } } | undefined;
    if (!back?.code || !activity?.contestRound?.roundId || !(back.phaseOrder as unknown[])?.length) {
      console.error(`✗ ${period}교시 ${classNo}반 문서가 제대로 안 써졌습니다 (code/activity/phaseOrder).`);
      process.exit(1);
    }
    const labels = back.phaseLabels as Record<string, string>;
    console.log(
      `✓ ${ref.id} - ${LESSON_NO}차시 수업 코드 ${back.code} · 마음 체크인 ${back.moodCheckEnabled ? "켬" : "끔"} · ${back.status}\n` +
        `  단계: ${(back.phaseOrder as string[]).map((ph) => labels[ph] ?? ph).join(" → ")} · 회차 ${activity.contestRound.roundId} · 게임 ${activity.contestRound.gameIds?.length ?? 0}편`,
    );
  }

  console.log(`\n${DATE} 준비됐습니다. 상태 scheduled - 교사 화면에서 시작하세요.`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

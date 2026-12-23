/**
 * 정보 44차 「내 마음 돌아보기」 수업 열기 (계획은 seed-lesson44.ts 가 먼저). 정보 마지막 수업.
 *
 *   node --env-file=.env.local scripts/open-info-44.ts 2026-12-29 2:2 4:4   (12/29 1-2·1-4)
 *   node --env-file=.env.local scripts/open-info-44.ts 2026-12-30 5:1 6:3   (12/30 1-1·1-3)
 * 같은 날 다른 세션(마음 톡톡·진로탐색 등) 코드와 겹치지 않게, 그날 세션 코드를 모두 피한다.
 *
 * 상태는 scheduled 로만 만든다 - 교사가 대시보드에서 시작한다. 이미 있는 세션은 건드리지 않는다.
 * rewardGame(UNO)·phaseOrder·phaseLabels 를 처음부터 싣는다 (빠지면 보상 게임이 안 열린다).
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { LESSON_NO_44 } from "./lesson44-plan.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다. --env-file=.env.local 을 붙였는지 확인하세요.`);
    process.exit(1);
  }
  return value;
}

const db = getFirestore(
  initializeApp({
    credential: cert({
      projectId: requiredEnv("FIREBASE_PROJECT_ID"),
      clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
      privateKey: requiredEnv("FIREBASE_PRIVATE_KEY").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n"),
    }),
  }),
);
db.settings({ ignoreUndefinedProperties: true });

const args = process.argv.slice(2);
const DATE = args[0] ?? "";
const PLAN_LIST: { period: number; classNo: number }[] =
  args.length > 1
    ? args.slice(1).map((pair) => {
        const [period, classNo] = pair.split(":").map(Number);
        return { period, classNo };
      })
    : [
        { period: 3, classNo: 3 },
        { period: 4, classNo: 4 },
      ];

if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE)) {
  console.error("✗ 날짜는 YYYY-MM-DD 로 적어 주세요.");
  process.exit(1);
}
if (args.length < 2) {
  console.error("✗ 날짜와 교시:반 을 적어 주세요 (예: 2026-12-29 2:2 4:4).");
  process.exit(1);
}
for (const { period, classNo } of PLAN_LIST) {
  if (!(period >= 1 && period <= 8) || ![1, 2, 3, 4].includes(classNo)) {
    console.error(`✗ 교시:반 이 이상합니다 (${period}:${classNo}).`);
    process.exit(1);
  }
}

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
  const plans = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO_44).get();
  const plan = plans.docs.find((d) => !(d.data() as { variant?: string }).variant);
  if (!plan) {
    console.error(`✗ ${LESSON_NO_44}차시 계획이 없습니다. seed-lesson44.ts 를 먼저 돌리세요.`);
    process.exit(1);
  }
  const p = plan.data() as Record<string, unknown>;

  const live = await db.collection("classSessions").where("status", "in", ["scheduled", "active"]).get();
  const sameDay = await db.collection("classSessions").where("date", "==", DATE).get();
  const taken = new Set([...live.docs, ...sameDay.docs].map((d) => String((d.data() as { code?: string }).code ?? "")));
  console.log(`그날·열린 세션 코드 (피함): ${[...taken].filter(Boolean).sort().join(", ")}`);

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
      lessonNo: LESSON_NO_44,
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
      hideDoneButton: p.hideDoneButton ?? true,
      game: p.game,
      gameExplainer: p.gameExplainer,
      rewardGame: p.rewardGame,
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
    const activity = back?.activity as { portfolioScope?: string; moodReport?: boolean } | undefined;
    const reward = back?.rewardGame as { url?: string } | undefined;
    if (!back?.code || activity?.portfolioScope !== "regular" || !activity.moodReport || !reward?.url || !(back.phaseOrder as unknown[])?.length) {
      console.error(`✗ ${period}교시 ${classNo}반 문서가 제대로 안 써졌습니다 (code/activity/phaseOrder).`);
      process.exit(1);
    }
    const labels = back.phaseLabels as Record<string, string>;
    console.log(
      `✓ ${ref.id} - ${LESSON_NO_44}차시 수업 코드 ${back.code} · ${back.status}\n` +
        `  단계: ${(back.phaseOrder as string[]).map((ph) => labels[ph] ?? ph).join(" → ")} · 보상 UNO`,
    );
  }

  console.log(`\n${DATE} 준비됐습니다. 상태 scheduled - 교사 화면에서 시작하세요.`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

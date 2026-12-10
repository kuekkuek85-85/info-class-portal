/**
 * 12/11(금) 정보과 수업 열기 - 38차 「대표 후보 게임 시험하고 고치기」(seed-lesson38.ts).
 *
 *   node --env-file=.env.local scripts/open-info-1211.ts [날짜]
 *
 * 시간표(교사 확정): 3교시 1-3 · 4교시 1-1(보강) · 5교시 1-1 · 6교시 1-2. 1-4 는 수업 없음(다음에 37차).
 * · 1-1 은 두 시간 모두 38차 세션을 교시마다 연다. 피드백·게임은 활동 통(game-upgrade)이 같아 이어진다.
 *   4교시 = 대기 → ① 시험(마무리 없음), 5교시 = ② 역할별 → ③ 고친 게임 다시 해 보기 → ④ 마무리
 *   (lesson38-variants.ts). 5교시는 같은 날 두 번째라 마음 체크인을 끈다.
 * · 네 세션 모두 피드백 승인 모드(feedbackApproval) 켬, 되돌아가기 끔.
 * · 1-3 37차 세션(2026-12-07__6__3)이 ③ 발표에서 열린 채라, 지난 수업 자동 종료와 같은 방식으로
 *   status 만 ended 로 닫는다(학생 답·투표·후보 결과는 그대로).
 * · 되돌아가기 기본 off.
 */

import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { variantFor } from "./lesson38-variants.ts";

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

const DATE = process.argv[2] ?? "2026-12-11";
const LESSON_NO = 38;
const PLAN_LIST: { period: number; classNo: number; moodCheck: boolean }[] = [
  { period: 3, classNo: 3, moodCheck: true },
  { period: 4, classNo: 1, moodCheck: true },
  // 1-1 둘째 시간: 같은 날 두 번 마음 체크인을 묻지 않는다
  { period: 5, classNo: 1, moodCheck: false },
  { period: 6, classNo: 2, moodCheck: true },
];
/** 열린 채 남은 지난 수업 - 지난 수업 자동 종료(closeExpiredSessions)와 같게 status 만 닫는다 */
const CLOSE_STALE = ["2026-12-07__6__3"];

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
  for (const id of CLOSE_STALE) {
    const ref = db.collection("classSessions").doc(id);
    const data = (await ref.get()).data() as { status?: string; endedAt?: number | null } | undefined;
    if (data?.status === "active") {
      await ref.set({ status: "ended", endedAt: data.endedAt ?? Date.now() }, { merge: true });
      console.log(`· 닫음  ${id} (열린 채 남은 지난 수업)`);
    }
  }

  const plans = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO).get();
  const plan = plans.docs.find((d) => !(d.data() as { variant?: string }).variant);
  if (!plan) {
    console.error(`✗ ${LESSON_NO}차시 계획이 없습니다. seed-lesson38.ts 를 먼저 돌리세요.`);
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
      rewardGame: p.rewardGame ?? null,
      progress: p.progress,
      assessment: p.assessment,
      video: p.video,
      videoPrompts: [],
      reflectionQuestions: p.reflectionQuestions,
      reflectionPublic: p.reflectionPublic,
      reflectionAnswerKey: p.reflectionAnswerKey ?? undefined,
      // 반별 단계 구성 (1-1 두 시간은 교시마다 다르다)
      phaseOrder: variantFor(sessionId).phaseOrder,
      phaseLabels: variantFor(sessionId).phaseLabels,
      focusExempt: p.focusExempt ?? [],
      // 되돌아가기는 기본 off (교사 표준). 수업 중 교사가 필요하면 켠다.
      freeNavigation: false,
      // 피드백은 교사 승인 후 전달 (12/10 교사 결정 "승인 모드 켜고 시작"). 대시보드에서 끌 수 있다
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

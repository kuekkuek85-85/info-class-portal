/**
 * 12/3(목) 정보과 수업 열기 - 4교시 1-4 35차 (12/2 열기와 같은 꼴).
 *
 *   node --env-file=.env.local scripts/open-info-1203.ts            세션 열기 (scheduled)
 *   node --env-file=.env.local scripts/open-info-1203.ts --recount  수업 직전 「이미 통과」 명단만 다시 세기
 *
 * · 「이미 통과」(prePassed) 기준 (교사 확정): 34·35차 마지막 검토가 「고생하셨습니다」(good)
 *   AND 35차 ⑥ 실물 테스트 「잘 된 것」(mb35_test_ok) 5자 이상. 1-4 는 12/2 에 34차를 해서 열 때는 0명이다.
 * · --recount 는 학생이 이미 들어왔으면 쓰지 않는다(입장할 때 출석에 통과가 적히므로 먼저 확인).
 * · 35차 세션만: 이미 최종 제출한 학생은 자유시간 - 「게임 모음(/games)」 안내를 ①·⑥ 단계에 붙이고,
 *   「선생님께 최종 제출하기」 뒤 보상도 UNO 한 판 대신 게임 고르기 카드로 바꾼다(계획은 그대로, 세션에만).
 * · 되돌아가기 기본 off, 대기 = 마음 체크인 + 파이썬 타자 도우미(계획 그대로).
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

const RECOUNT = process.argv.includes("--recount");
const DATE = process.argv.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) ?? "2026-12-03";
const PLAN_LIST: { period: number; classNo: number; lessonNo: number; planDocId?: string; pending?: string }[] = [
  { period: 4, classNo: 4, lessonNo: 35, planDocId: "cvxJPfTa7VWxW1QMXbbi" },
];

/** 35차 세션에만: 이미 낸 학생용 게임 모음 안내 (같은 키가 겹치지 않게 _games_ 접두) */
const GAMES_NOTE = (phase: string) => ({
  key: `_games_note_${phase}`,
  phase,
  label: "이미 「선생님께 최종 제출하기」를 했나요?",
  hint: "다 낸 학생은 자유시간이에요. 아래 단추로 게임 모음을 열어요.",
  kind: "note",
  linkUrl: "/games",
  linkLabel: "게임 모음 열기 (새 탭)",
  maxLength: 0,
});
const GAMES_REWARD = {
  heading: "최종 제출 완료! 🎮",
  body: "수고했어요. 게임을 하나 골라 쉬어요. 선생님이 부르면 돌아오세요.",
  url: "",
  requires: [],
  games: [
    { label: "게임 모음", url: "/games" },
    { label: "UNO", url: "https://uno-game-gilt.vercel.app/" },
  ],
};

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

async function findPlan(lessonNo: number, planDocId?: string) {
  if (planDocId) {
    const doc = await db.collection("lessonPlans").doc(planDocId).get();
    return doc.exists ? doc : null;
  }
  const plans = await db.collection("lessonPlans").where("lessonNo", "==", lessonNo).get();
  return plans.docs.find((d) => !(d.data() as { variant?: string }).variant) ?? null;
}

/** 「이미 통과」 학번: 이 반 학생 중 34·35차 마지막 검토 good AND mb35_test_ok 5자 이상 */
async function prePassedOf(classNo: number): Promise<string[]> {
  const arts = await db.collection("artifacts").where("activityId", "==", "microbit-makecode").get();
  const out: string[] = [];
  for (const d of arts.docs) {
    const a = d.data() as {
      studentId: string;
      answers?: Record<string, string>;
      stepFeedback?: { at: number; verdict: string; lessonNo?: number };
      stepFeedbackHistory?: { at: number; verdict: string; lessonNo?: number }[];
    };
    const sid = String(a.studentId);
    if (Number(sid.slice(1, 3)) !== classNo || Number(sid.slice(3)) >= 30) continue;
    const hist = [...(a.stepFeedbackHistory ?? [])];
    if (a.stepFeedback && !hist.some((h) => h.at === a.stepFeedback!.at)) hist.push(a.stepFeedback);
    const last = hist.filter((h) => h.lessonNo === 34 || h.lessonNo === 35).sort((x, y) => y.at - x.at)[0];
    if (last?.verdict === "good" && String(a.answers?.mb35_test_ok ?? "").trim().length >= 5) out.push(sid);
  }
  return out.sort();
}

async function recount(): Promise<void> {
  for (const { period, classNo } of PLAN_LIST) {
    const sessionId = `${DATE}__${period}__${classNo}`;
    const ref = db.collection("classSessions").doc(sessionId);
    const s = (await ref.get()).data() as { prePassed?: string[]; status: string } | undefined;
    if (!s) { console.log(`· 세션 없음 ${sessionId}`); continue; }
    const att = await db.collection("attendance").where("sessionId", "==", sessionId).get();
    const next = await prePassedOf(classNo);
    console.log(`· ${sessionId} (${s.status}, 출석 ${att.size}) 이미 통과 ${(s.prePassed ?? []).length} -> ${next.length} [${next.join(" ")}]`);
    if (att.size > 0) { console.log("  ✗ 이미 학생이 들어왔습니다. 쓰지 않았습니다. 먼저 확인하세요."); continue; }
    await ref.update({ prePassed: next });
    console.log("  ✓ 반영");
  }
  process.exit(0);
}

async function main(): Promise<void> {
  if (RECOUNT) return recount();
  const live = await db.collection("classSessions").where("status", "in", ["scheduled", "active"]).get();
  const taken = new Set(live.docs.map((d) => String((d.data() as { code?: string }).code ?? "")));

  for (const { period, classNo, lessonNo, planDocId, pending } of PLAN_LIST) {
    if (pending) {
      console.log(`· 건너뜀  ${period}교시 ${classNo}반 ${lessonNo}차시 - ${pending}`);
      continue;
    }
    const sessionId = `${DATE}__${period}__${classNo}`;
    const existing = await db.collection("classSessions").doc(sessionId).get();
    if (existing.exists) {
      const s = existing.data() as { code: string; status: string; lessonNo: number };
      console.log(`· 이미 있음  ${period}교시 ${classNo}반 - ${s.lessonNo}차시 코드 ${s.code} (${s.status})`);
      continue;
    }

    const plan = await findPlan(lessonNo, planDocId);
    if (!plan) {
      console.error(`✗ ${lessonNo}차시 계획(${planDocId ?? "기본"})이 없습니다. seed 를 먼저 돌리세요.`);
      process.exit(1);
    }
    const p = plan.data() as Record<string, unknown>;
    const code = await pickCode(taken);

    await db.collection("classSessions").doc(sessionId).set({
      lessonPlanId: plan.id,
      lessonNo,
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
      activity:
        lessonNo === 35
          ? {
              ...(p.activity as Record<string, unknown>),
              worksheet: [
                GAMES_NOTE("problem"),
                ...((p.activity as { worksheet: Record<string, unknown>[] }).worksheet),
                GAMES_NOTE("emotion"),
              ],
            }
          : p.activity,
      moodCheckEnabled: p.moodCheckEnabled,
      hideDoneButton: p.hideDoneButton ?? false,
      game: p.game,
      gameExplainer: p.gameExplainer,
      rewardGame: lessonNo === 35 ? GAMES_REWARD : (p.rewardGame ?? null),
      progress: p.progress,
      assessment: p.assessment,
      video: p.video,
      videoPrompts: [],
      reflectionQuestions: p.reflectionQuestions,
      reflectionPublic: p.reflectionPublic,
      reflectionAnswerKey: p.reflectionAnswerKey ?? undefined,
      phaseOrder: p.phaseOrder ?? [],
      phaseLabels: p.phaseLabels ?? {},
      focusExempt: p.focusExempt ?? [],
      // 되돌아가기는 기본 off (교사 표준). 수업 중 교사가 필요하면 켠다.
      freeNavigation: false,
      // 이미 통과한 학생 (types.ts prePassed). 수업 직전에 --recount 로 다시 센다
      prePassed: await prePassedOf(classNo),
    });

    const back = (await db.collection("classSessions").doc(sessionId).get()).data() as Record<string, unknown> | undefined;
    if (!back?.code || !back?.activity || (p.rewardGame && !back?.rewardGame)) {
      console.error(`✗ ${period}교시 ${classNo}반 문서가 제대로 안 써졌습니다 (code/activity/rewardGame). 33·34차는 보상 게임이 없어 rewardGame 을 검사하지 않는다.`);
      process.exit(1);
    }
    console.log(
      `✓ ${period}교시 ${classNo}반 - ${lessonNo}차시 「${back.title}」 (${plan.id}) 수업 코드 ${back.code}\n` +
        `  phaseOrder=${JSON.stringify(back.phaseOrder)} reflectionAnswerKey=${back.reflectionAnswerKey ?? "-"} 이미 통과 ${(back.prePassed as string[] | undefined)?.length ?? 0}명`,
    );
  }

  console.log(`\n${DATE} 준비됐습니다. 상태 scheduled - 교사 화면에서 시작하세요.`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

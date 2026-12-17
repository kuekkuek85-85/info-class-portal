/**
 * 「디지털 마음 톡톡」 목요일 2기 마지막 두 수업 계획 등록 (내용은 mt-thu2-final-plans.ts).
 *
 *   node --env-file=.env.local scripts/seed-mt-thu2-final.ts            # 7·8번째 계획 문서만 등록·갱신
 *   node --env-file=.env.local scripts/seed-mt-thu2-final.ts --check    # DB 안 건드리고 내용만 점검
 *
 * 수업(세션)은 만들지도 고치지도 않는다. 이미 연 수업은 open-mt-thu2-final.ts --update 로 고친다.
 */

import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { FINAL_PLANS } from "./mt-thu2-final-plans.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다.`);
    process.exit(1);
  }
  return value;
}

/** 학생 글 규칙: 블록당 3줄 이내, 긴 대쉬 금지, 단계와 문항이 서로 맞는지 */
function problems(): string[] {
  const out: string[] = [];
  for (const [no, { plan }] of Object.entries(FINAL_PLANS)) {
    const text = JSON.stringify({ ...plan, activity: { ...plan.activity, worksheet: plan.activity.worksheet } });
    if (/[\u2013\u2014]/.test(text)) out.push(`${no}번째: 긴 대쉬가 있습니다`);
    if (/8주|회기/.test(text)) out.push(`${no}번째: '8주·회기' 표현이 있습니다`);
    for (const q of plan.activity.worksheet) {
      if (q.hint.split("\n").length > 3) out.push(`${no}번째 ${q.key}: 안내가 3줄을 넘습니다`);
      const phase = q.phase === "worksheet" ? "draw" : q.phase;
      if (!(plan.phaseOrder as string[]).includes(phase)) out.push(`${no}번째 ${q.key}: 단계 ${phase} 가 순서에 없습니다`);
    }
    for (const ph of plan.phaseOrder) {
      if (ph !== "waiting" && !(ph in plan.phaseLabels)) out.push(`${no}번째: 단계 ${ph} 의 이름이 없습니다`);
    }
  }
  return out;
}

async function main(): Promise<void> {
  const bad = problems();
  if (bad.length > 0) {
    for (const line of bad) console.error(`✗ ${line}`);
    process.exit(1);
  }
  console.log("✓ 내용 점검 통과 (3줄 이내, 대쉬 없음, 단계·문항 맞음)");
  if (process.argv.includes("--check")) return;

  const db = getFirestore(
    initializeApp({
      credential: cert({
        projectId: requiredEnv("FIREBASE_PROJECT_ID"),
        clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
        privateKey: requiredEnv("FIREBASE_PRIVATE_KEY").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n"),
      }),
    }),
  );
  requiredEnv("CANVA_INVITE_MT_THU_2");
  for (const [no, { planId, plan }] of Object.entries(FINAL_PLANS)) {
    const ref = db.collection("lessonPlans").doc(planId);
    const snap = await ref.get();
    await ref.set({ ...plan, createdAt: snap.exists ? snap.data()?.createdAt : Date.now(), updatedAt: Date.now() });
    console.log(`${snap.exists ? "↻ 갱신" : "✓ 등록"} ${no}번째 · ${plan.title} (${planId})`);
  }
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});
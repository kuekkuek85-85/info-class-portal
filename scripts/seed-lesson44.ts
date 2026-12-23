/**
 * 44차시 계획 등록 - 「내 마음 돌아보기」 (정보 마지막 수업, 내용은 lesson44-plan.ts).
 *
 *   node --env-file=.env.local scripts/seed-lesson44.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson44.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * 수업 열기는 open-info-44.ts (12/29 1-2·1-4, 12/30 1-1·1-3).
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { LESSON_NO_44, PLAN_44 } from "./lesson44-plan.ts";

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

const FORCE = process.argv.includes("--force");

async function main(): Promise<void> {
  if (/[\u2013\u2014]/.test(JSON.stringify(PLAN_44))) {
    console.error("✗ 긴 대쉬가 있습니다.");
    process.exit(1);
  }
  const found = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO_44).get();
  const mine = found.docs.filter((d) => !(d.data() as { variant?: string }).variant);
  const now = Date.now();
  if (mine.length === 0) {
    const ref = await db.collection("lessonPlans").add({ ...PLAN_44, createdAt: now, updatedAt: now });
    console.log(`＋ 등록 - ${PLAN_44.title} (${ref.id})`);
  } else {
    const doc = mine[0];
    await doc.ref.set({ ...PLAN_44, updatedAt: now }, { merge: true });
    await doc.ref.update({ phaseLabels: PLAN_44.phaseLabels, activity: PLAN_44.activity });
    console.log(`↻ 갱신 - ${PLAN_44.title} (${doc.id})`);

    const live = await db
      .collection("classSessions")
      .where("lessonNo", "==", LESSON_NO_44)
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
          title: PLAN_44.title,
          moodCheckEnabled: PLAN_44.moodCheckEnabled,
          hideDoneButton: PLAN_44.hideDoneButton,
          game: PLAN_44.game,
          rewardGame: PLAN_44.rewardGame,
          reflectionQuestions: PLAN_44.reflectionQuestions,
          reflectionPublic: PLAN_44.reflectionPublic,
          focusExempt: PLAN_44.focusExempt,
          phaseOrder: PLAN_44.phaseOrder,
        },
        { merge: true },
      );
      await session.ref.update({ phaseLabels: PLAN_44.phaseLabels, activity: PLAN_44.activity });
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log("단계: 대기(마음 체크인) → 내 마음 돌아보기 → 마음 후기 (보상 게임 없음)");
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 등록 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

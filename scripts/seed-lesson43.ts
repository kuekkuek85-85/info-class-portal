/**
 * 43차시 계획 등록 - 「1년 돌아보기와 수업 설문」 (정보 마지막 전 시간, 내용은 lesson43-plan.ts).
 *
 *   node --env-file=.env.local scripts/seed-lesson43.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson43.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * 수업 열기는 open-info-43.ts (12/24 1-3·1-4, 12/28 1-1·1-2 는 같은 계획을 날짜·반만 바꿔 연다).
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { LESSON_NO_43, PLAN_43 } from "./lesson43-plan.ts";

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
  if (/[\u2013\u2014]/.test(JSON.stringify(PLAN_43))) {
    console.error("✗ 긴 대쉬가 있습니다.");
    process.exit(1);
  }
  const found = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO_43).get();
  const mine = found.docs.filter((d) => !(d.data() as { variant?: string }).variant);
  const now = Date.now();
  if (mine.length === 0) {
    const ref = await db.collection("lessonPlans").add({ ...PLAN_43, createdAt: now, updatedAt: now });
    console.log(`＋ 등록 - ${PLAN_43.title} (${ref.id})`);
  } else {
    const doc = mine[0];
    await doc.ref.set({ ...PLAN_43, updatedAt: now }, { merge: true });
    await doc.ref.update({ phaseLabels: PLAN_43.phaseLabels, activity: PLAN_43.activity });
    console.log(`↻ 갱신 - ${PLAN_43.title} (${doc.id})`);

    const live = await db
      .collection("classSessions")
      .where("lessonNo", "==", LESSON_NO_43)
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
          title: PLAN_43.title,
          moodCheckEnabled: PLAN_43.moodCheckEnabled,
          hideDoneButton: PLAN_43.hideDoneButton,
          game: PLAN_43.game,
          rewardGame: PLAN_43.rewardGame,
          reflectionQuestions: PLAN_43.reflectionQuestions,
          reflectionPublic: PLAN_43.reflectionPublic,
          focusExempt: PLAN_43.focusExempt,
          phaseOrder: PLAN_43.phaseOrder,
        },
        { merge: true },
      );
      await session.ref.update({ phaseLabels: PLAN_43.phaseLabels, activity: PLAN_43.activity });
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log(`단계: ${(PLAN_43.phaseOrder ?? []).map((p) => PLAN_43.phaseLabels?.[p] ?? p).join(" → ")}`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 등록 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

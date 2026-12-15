/**
 * 40차시 계획 등록 - 「반대항전 - 휴대폰으로 기록 도전」 (12/17 목·12/18 금 휴대폰 수업, 2026-12-16 교사 구상).
 *
 *   node --env-file=.env.local scripts/seed-lesson40.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson40.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * 39차(seed-lesson39.ts)와 같은 반대항전을 휴대폰으로 이어 한다. 다른 점은 셋:
 *  1) 아직 안 해 본 게임이 목록 위로 (galleryUnplayedFirst). 판단은 그 학생의 기록(연 기록 playedAt·점수·글) 유무.
 *     이미 한 게임은 아래로, 안 해 본 게임끼리는 39차처럼 학생별 고정 무작위. 카드에 「안 해 봤어요」 표시.
 *  2) 안내에 휴대폰 조작 한 줄 (터치 버튼은 터치 화면에서만 뜬다, contest-hooks.ts)
 *  3) 성찰 답 칸 gu40_reflect
 * 대기 = 마음 체크인만(타자 링크 없음), 피드백 칸·반응 없음, 점수 자동 저장·동점 가르기는 39차 그대로.
 * 세션 열기는 목·금 시간표를 받은 뒤 open 스크립트로 한다 (이 스크립트는 계획만).
 */

import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

import type { LessonPlan } from "../src/lib/types.ts";
import { PHONE_INTRO_39, PLAN_39 } from "./seed-lesson39.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다. --env-file=.env.local 을 붙였는지 확인하세요.`);
    process.exit(1);
  }
  return value;
}

const LESSON_NO = 40;
const FORCE = process.argv.includes("--force");

export const PLAN_40: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  ...PLAN_39,
  lessonNo: LESSON_NO,
  title: "반대항전 - 휴대폰으로 기록 도전",
  reflectionQuestions: ["오늘 처음 해 본 게임 중 가장 기억에 남는 게임과, 휴대폰으로 할 때 달랐던 점을 적어요"],
  reflectionAnswerKey: "gu40_reflect",
  activity: {
    ...PLAN_39.activity!,
    // 12/16 교사: 학생마다 아직 안 해 본 게임을 위로 (40차에만)
    galleryUnplayedFirst: true,
    galleryIntro: `게임이 끝나면 점수가 저절로 올라가요. 안 해 본 게임이 위에 있어요.\n${PHONE_INTRO_39}`,
  },
};

async function main(): Promise<void> {
  const app = initializeApp({
    credential: cert({
      projectId: requiredEnv("FIREBASE_PROJECT_ID"),
      clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
      privateKey: requiredEnv("FIREBASE_PRIVATE_KEY")
        .replace(/^["']|["']$/g, "")
        .replace(/\\n/g, "\n"),
    }),
  }, "seed-lesson40");
  const db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });

  const found = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO).get();
  const mine = found.docs.filter((d) => !(d.data() as { variant?: string }).variant);
  const now = Date.now();
  if (mine.length === 0) {
    const ref = await db.collection("lessonPlans").add({ ...PLAN_40, createdAt: now, updatedAt: now });
    console.log(`＋ 등록 - ${PLAN_40.title} (${ref.id})`);
  } else {
    const doc = mine[0];
    await doc.ref.set({ ...PLAN_40, updatedAt: now, quiz: FieldValue.delete() }, { merge: true });
    await doc.ref.update({ phaseLabels: PLAN_40.phaseLabels, activity: PLAN_40.activity });
    console.log(`↻ 갱신 - ${PLAN_40.title} (${doc.id})`);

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
      // status·phase·freeNavigation·출석·마음 체크인 여부·승인 모드는 건드리지 않는다
      await session.ref.set(
        {
          title: PLAN_40.title,
          hideDoneButton: PLAN_40.hideDoneButton,
          game: { ...PLAN_40.game, topLinks: [] },
          rewardGame: null,
          reflectionQuestions: PLAN_40.reflectionQuestions,
          reflectionAnswerKey: PLAN_40.reflectionAnswerKey,
          focusExempt: PLAN_40.focusExempt,
          phaseOrder: PLAN_40.phaseOrder,
          strictPhaseOrder: true,
        },
        { merge: true },
      );
      await session.ref.update({ phaseLabels: PLAN_40.phaseLabels, activity: PLAN_40.activity });
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log("단계: 대기 → 기분 → ① 반대항전 대표 게임(안 해 본 게임 먼저) → ② 마무리");
  process.exit(0);
}

if (process.argv[1]?.endsWith("seed-lesson40.ts")) {
  main().catch((error: unknown) => {
    console.error("✗ 실패:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
}

/**
 * 44차 「나의 정보 일기」 계획 등록 + 두 수업(1-2 12/29 2교시, 1-1 12/30 5교시)에 반영 (내용은 lesson43d-plan.ts).
 * 수업이 scheduled 이고 출석이 0건일 때만 쓴다.
 *
 *   node --env-file=.env.local scripts/seed-lesson43d.ts <백업파일> [--write] [--only 수업ID,수업ID]
 *
 * 기본은 미리 보기. --write 일 때만 쓴다. 쓰기 전에 문서를 백업하고 lastUpdateTime 조건을 건다.
 * 수업의 status·phase·코드·출석은 건드리지 않는다 (제목·단계·활동 내용만).
 */
import { writeFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { PLAN_43D, SESSIONS_43D } from "./lesson43d-plan.ts";

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`환경변수 ${k} 가 없습니다 (--env-file=.env.local)`);
  return v;
};
const db = getFirestore(initializeApp({ credential: cert({ projectId: env("FIREBASE_PROJECT_ID"), clientEmail: env("FIREBASE_CLIENT_EMAIL"), privateKey: env("FIREBASE_PRIVATE_KEY").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n") }) }));
db.settings({ ignoreUndefinedProperties: true });

const WRITE = process.argv.includes("--write");
const BACKUP = process.argv[2];
if (!BACKUP || BACKUP.startsWith("--")) throw new Error("백업 파일 경로를 첫 인자로 주세요");
if (/[\u2013\u2014]/.test(JSON.stringify(PLAN_43D))) throw new Error("긴 대쉬가 있습니다");

const plans = await db.collection("lessonPlans").where("lessonNo", "==", PLAN_43D.lessonNo).get();
const mine = plans.docs.find((d) => (d.data() as { variant?: string }).variant === "diary");
// --only 아이디,아이디 : 그 수업만 (이미 반영한 수업은 다시 쓰지 않게)
const onlyArg = process.argv[process.argv.indexOf("--only") + 1];
const targetIds = process.argv.includes("--only") ? onlyArg.split(",").filter((id) => SESSIONS_43D.includes(id)) : SESSIONS_43D;
if (targetIds.length === 0) throw new Error("--only 의 수업이 SESSIONS_43D 에 없습니다");
const sessions = await Promise.all(targetIds.map((id) => db.collection("classSessions").doc(id).get()));

const backup: Record<string, unknown> = {};
for (const s of [...(mine ? [mine] : []), ...sessions]) {
  if (!s.exists) throw new Error(`없음 ${s.ref.path}`);
  backup[s.ref.path] = { updateTime: s.updateTime?.toDate().toISOString(), data: s.data() };
  const d = s.data() as Record<string, unknown>;
  console.log(`${s.ref.path}: status=${d.status ?? "-"} phase=${d.phase ?? "-"} 단계 ${(d.phaseOrder as string[] | undefined)?.join(">")}`);
}
for (const s of sessions) {
  const d = s.data() as { status?: string };
  const att = await db.collection("attendance").where("sessionId", "==", s.id).count().get();
  console.log(`${s.id}: 출석 ${att.data().count}건`);
  if (d.status !== "scheduled" || att.data().count > 0) throw new Error(`${s.id}: scheduled 이고 출석 0건일 때만 씁니다`);
}
writeFileSync(BACKUP, JSON.stringify(backup, null, 1));
console.log(`백업: ${BACKUP}`);
console.log(`새 단계: ${(PLAN_43D.phaseOrder ?? []).map((p) => PLAN_43D.phaseLabels?.[p] ?? p).join(" > ")}`);
if (!WRITE) {
  console.log("(미리 보기만. --write 로 씀)");
  process.exit(0);
}

const now = Date.now();
let planId = mine?.id;
if (mine) {
  await mine.ref.set({ ...PLAN_43D, variant: "diary", updatedAt: now }, { merge: true });
  await mine.ref.update({ phaseLabels: PLAN_43D.phaseLabels, activity: PLAN_43D.activity });
} else {
  planId = (await db.collection("lessonPlans").add({ ...PLAN_43D, variant: "diary", createdAt: now, updatedAt: now })).id;
}
console.log(`계획 ${planId}`);

for (const s of sessions) {
  await s.ref.update(
    {
      title: PLAN_43D.title,
      lessonPlanId: planId,
      phaseLabels: PLAN_43D.phaseLabels,
      phaseOrder: PLAN_43D.phaseOrder,
      reflectionQuestions: PLAN_43D.reflectionQuestions,
      reflectionPublic: PLAN_43D.reflectionPublic,
      activity: JSON.parse(JSON.stringify(PLAN_43D.activity)),
    },
    { lastUpdateTime: s.updateTime! },
  );
  const d = (await s.ref.get()).data() as { status?: string; phase?: string; code?: string; phaseOrder?: string[]; activity?: { infoDiary?: boolean } };
  console.log(`✓ ${s.id}: status=${d.status} phase=${d.phase} code=${d.code} 단계 ${d.phaseOrder?.join(">")} infoDiary=${d.activity?.infoDiary}`);
}
process.exit(0);

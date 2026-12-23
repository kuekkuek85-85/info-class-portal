/**
 * 「디지털 마음 톡톡」 목요일 2기 7·8번째 수업 열기 (계획은 mt-thu2-final-plans.ts).
 *
 *   node --env-file=.env.local scripts/open-mt-thu2-final.ts --lesson=7 --date=2026-12-24
 *   node --env-file=.env.local scripts/open-mt-thu2-final.ts --lesson=8 --date=2026-12-29
 *     --period=7   교시 (기본 7: 6~7교시 수업의 코드가 7교시 끝까지 살아 있게)
 *     --dry-run    DB 를 읽기만 하고 만들 내용을 보여 준다
 *     --update     이미 만든 수업의 내용만 고친다 (예정·대기 상태이고 출석·체크인 0건일 때만)
 *     --extras     8번째에 마음일기(돌아보기 뒤)·수업 설문(그 뒤)을 덧붙인다
 *
 * 요일은 검사하지 않는다. 12/29 는 화요일이지만 목요일 시간표라 목2기(mt-thu-2)로 연다. 분반·명단은
 * 날짜가 아니라 분반 열쇠로 정해지고, 코드는 그 날짜 7교시 끝 + 10분까지 산다 (12/17 코드 확인).
 * 만들어도 예정(scheduled)·대기 화면이다. 시작은 교사가 누른다.
 */

import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

import { CLASS_NO, CLOSING_PLAN_WITH_EXTRAS, FINAL_PLANS, GROUP_KEY, GROUP_LABEL } from "./mt-thu2-final-plans.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다.`);
    process.exit(1);
  }
  return value;
}

function stop(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const LESSON = arg("lesson");
const DATE = arg("date") ?? "";
const PERIOD = Number(arg("period") ?? 7);
const DRY = process.argv.includes("--dry-run");
const UPDATE = process.argv.includes("--update");
// 8번째에 마음일기·수업 설문을 덧붙인다 (교사가 넣기로 하면, 보통 --update 와 함께)
const EXTRAS = process.argv.includes("--extras");

if (LESSON !== "7" && LESSON !== "8") stop("--lesson=7 또는 --lesson=8 을 적어 주세요.");
const at = new Date(`${DATE}T00:00:00Z`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE) || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== DATE) {
  stop("--date=YYYY-MM-DD 를 적어 주세요.");
}
if (!Number.isInteger(PERIOD) || PERIOD < 1 || PERIOD > 7) stop("--period 는 1~7 입니다.");

const WEEKDAY = "일월화수목금토"[at.getUTCDay()];
const SESSION_ID = `${DATE}__${PERIOD}__${GROUP_KEY}`;

async function main(): Promise<void> {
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
  if (EXTRAS && LESSON !== "8") stop("--extras 는 8번째에만 씁니다.");
  const { planId, plan: basePlan } = FINAL_PLANS[LESSON as "7" | "8"];
  const plan = EXTRAS ? CLOSING_PLAN_WITH_EXTRAS : basePlan;
  if (LESSON === "7") requiredEnv("CANVA_INVITE_MT_THU_2");

  // 세션에는 목2기 주소만 남기고 분반 표는 지운다 (남으면 남의 분반 토큰이 학생 브라우저로 샌다)
  const worksheet = plan.activity.worksheet.map((q) => {
    const { linkUrlByGroup, ...rest } = q as typeof q & { linkUrlByGroup?: Record<string, string> };
    return linkUrlByGroup ? { ...rest, linkUrl: linkUrlByGroup[GROUP_KEY] ?? "" } : rest;
  });
  const { groups, ...content } = { ...plan, activity: { ...plan.activity, worksheet } };
  if (groups.length !== 1 || groups[0].key !== GROUP_KEY) stop("목2기 전용 계획이 아닙니다.");

  const ref = db.collection("classSessions").doc(SESSION_ID);
  const [existing, sameDay, roster] = await Promise.all([
    ref.get(),
    db.collection("classSessions").where("date", "==", DATE).get(),
    db.collection("enrollments").where("groupKey", "==", GROUP_KEY).get(),
  ]);

  console.log(`${LESSON}번째 · ${plan.title}`);
  console.log(`  ${DATE}(${WEEKDAY}) ${PERIOD}교시 · ${GROUP_LABEL} · 명단 ${roster.size}명 · ${SESSION_ID}`);
  console.log(`  흐름: 대기 > ${plan.phaseOrder.slice(1).map((ph) => (plan.phaseLabels as Record<string, string>)[ph]).join(" > ")}`);
  console.log(`  감상 ${plan.activity.galleryEnabled ? `켬 ${JSON.stringify(plan.activity.galleryAnswerKeys)}` : "끔"} · 통 ${plan.activity.activityId}`);
  if (JSON.stringify(content).includes("linkUrlByGroup")) stop("분반 주소 표가 남아 있습니다.");
  for (const d of sameDay.docs.filter((x) => x.id !== SESSION_ID && String(x.data().groupKey ?? "").startsWith("mt-"))) {
    console.log(`  ! 같은 날 마음 톡톡 수업이 또 있습니다: ${d.id}`);
  }

  if (UPDATE) {
    if (!existing.exists) stop("고칠 수업이 없습니다.");
    const cur = existing.data() as { code?: string; status?: string; phase?: string; lessonNo?: number };
    const [att, mood] = await Promise.all(
      ["attendance", "moodEntries"].map((c) => db.collection(c).where("sessionId", "==", SESSION_ID).get()),
    );
    console.log(`  고치기 전: ${cur.lessonNo}차시 · ${cur.status} · ${cur.phase} · 출석 ${att.size} · 체크인 ${mood.size}`);
    if (cur.status !== "scheduled" || cur.phase !== "waiting" || att.size > 0 || mood.size > 0) {
      stop("이미 시작했거나 학생이 들어와 있습니다. 손대지 않고 멈춥니다.");
    }
    if (DRY) return console.log("  (dry-run: 쓰지 않았습니다)");
    // 코드·상태·단계·메모는 그대로 두고 내용만
    await ref.update({ ...content, lessonPlanId: planId, quiz: "quiz" in content ? content.quiz : FieldValue.delete() });
    return console.log(`✓ 고침 · 코드 ${cur.code}`);
  }

  if (existing.exists) stop(`이미 있습니다 (코드 ${existing.data()?.code}, ${existing.data()?.status}). 덮어쓰지 않습니다. 내용만 고치려면 --update`);
  if (DRY) return console.log("  (dry-run: 쓰지 않았습니다)");

  // 끝나지 않은 수업과 그날 수업의 코드를 피한다
  const [live, reserved] = await Promise.all([
    db.collection("classSessions").where("status", "in", ["scheduled", "active"]).get(),
    db.collection("codeReservations").where("date", "==", DATE).get(),
  ]);
  const used = new Set([...live.docs, ...sameDay.docs, ...reserved.docs].map((d) => String(d.data().code ?? "")));
  let code = "";
  for (let n = 11; n <= 99 && !code; n += 1) if (!used.has(String(n))) code = String(n);
  if (!code) stop("쓸 수 있는 수업 코드가 없습니다.");

  const now = Date.now();
  const planRef = db.collection("lessonPlans").doc(planId);
  const planSnap = await planRef.get();
  const batch = db.batch();
  batch.set(planRef, { ...plan, createdAt: planSnap.exists ? planSnap.data()?.createdAt : now, updatedAt: now });
  // create: 그 사이 같은 코드나 같은 수업이 생겼으면 통째로 실패한다
  batch.create(db.collection("codeReservations").doc(`${DATE}__${code}`), { date: DATE, code, createdAt: now });
  batch.create(ref, {
    ...content,
    id: SESSION_ID,
    lessonPlanId: planId,
    classNo: CLASS_NO,
    groupKey: GROUP_KEY,
    groupLabel: GROUP_LABEL,
    date: DATE,
    period: PERIOD,
    code,
    status: "scheduled",
    phase: "waiting",
    rehearsal: false,
    demo: false,
    teacherNote: "",
    startedAt: null,
    endedAt: null,
    createdAt: now,
  });
  await batch.commit();
  console.log(`✓ 만듦 · 코드 ${code} · 예정(scheduled) · 대기 화면`);
}

main().then(
  () => process.exit(0),
  (error: unknown) => stop(`실패: ${error instanceof Error ? error.message : error}`),
);
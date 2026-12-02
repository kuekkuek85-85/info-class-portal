/**
 * 「디지털 마음 톡톡」 7회기(목요일판: 릴레이 그림 + 우리 학교 규칙 만들기) - 목요일 2기 수업을 연다.
 *
 *   node --env-file=.env.local scripts/open-mt7-thu2.ts [--date=YYYY-MM-DD] [--rehearsal]
 *   (기본: 오늘(KST) 7교시 -> 날짜__7__mt-thu-2)
 *
 * 교사 지시 "화요일 2기(12/1)에 했던 그대로". open-mt7-tue2.ts 에서 분반만 바꿨다
 * (mt-thu-2, CLASS_NO 4). 계획은 목요일판(activityId mt-2026-7-thu)이고 세션 모양도 같다:
 *  · 대기=마음 체크인만(game·gameExplainer 비움), freeNavigation off, hideDoneButton on,
 *    마음 체크인 관문 on, phaseOrder 에서 mood 제외, 이미 있으면 덮지 않고 멈춤.
 *  · 감상은 rule_ideas 한 칸일 때만 켬. 릴레이 그림은 relayGroups 경로(세션별)로 공개.
 *  · 6~7교시 연속이지만 7교시 세션 하나(시작 후 15:55+10분까지 산다).
 * 목2기는 206 을 11/5 에 이미 해서 활동4·5 캐리오버 없음.
 */

import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import type { LessonPlan, WorksheetQuestion } from "../src/lib/types.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다.`);
    process.exit(1);
  }
  return value;
}

const app = initializeApp({
  credential: cert({
    projectId: requiredEnv("FIREBASE_PROJECT_ID"),
    clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
    privateKey: requiredEnv("FIREBASE_PRIVATE_KEY").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore(app);
db.settings({ ignoreUndefinedProperties: true });

const LESSON_NO = 207;
const ACTIVITY_ID = "mt-2026-7-thu";
const GROUP_KEY = "mt-thu-2";
const GROUP_LABEL = "목요일 2기";
/** 분반마다 다른 데이터 통 번호 (계획의 groups 와 같아야 한다) */
const CLASS_NO = 4;
/** 6~7교시 블록. 7교시로 하나만 연다 - 6교시로 열면 코드가 중간에 만료된다 */
const PERIOD = 7;

/** --rehearsal 이면 rehearsal: true (아무 때나 열림, clear-rehearsals 로 정리). */
const REHEARSAL = process.argv.includes("--rehearsal");

const EMPTY = { heading: "", body: "", url: "" };

/**
 * 계획에서 세션으로 복사 - snapshotOf 목록 + phaseOrder. activity 는 그대로 싣는다
 * (galleryEnabled: true · galleryAnswerKeys: ["rule_ideas"] 보존).
 */
function planContent(plan: LessonPlan, kept: WorksheetQuestion[]): Record<string, unknown> {
  const keys = plan.activity?.galleryAnswerKeys ?? [];
  const onlyRules = keys.length === 1 && keys[0] === "rule_ideas";
  return {
    lessonNo: plan.lessonNo,
    title: plan.title,
    moodCheckEnabled: plan.moodCheckEnabled,
    // 표준: 대기=마음 체크인만(대기 게임 없음)
    game: EMPTY,
    gameExplainer: EMPTY,
    progress: plan.progress,
    assessment: plan.assessment,
    video: plan.video,
    videoPrompts: plan.videoPrompts ?? [],
    reflectionQuestions: plan.reflectionQuestions,
    reflectionPublic: plan.reflectionPublic,
    quiz: plan.quiz,
    phaseOrder: (plan.phaseOrder ?? []).filter((ph) => ph !== "mood"),
    phaseLabels: plan.phaseLabels ?? {},
    focusExempt: plan.focusExempt ?? [],
    progressChecks: plan.progressChecks,
    // 표준: 되돌아가기 off, 마침 버튼 숨김
    freeNavigation: false,
    hideDoneButton: true,
    // 규칙(rule_ideas) 한 칸만 나갈 때만 감상을 켠다
    activity: {
      ...plan.activity,
      worksheet: kept,
      galleryEnabled: plan.activity?.galleryEnabled === true && onlyRules,
    },
  };
}

async function main(): Promise<void> {
  const byLesson = await db.collection("lessonPlans").where("lessonNo", "==", LESSON_NO).get();
  const planDoc = byLesson.docs.find(
    (d) => (d.data() as LessonPlan).activity?.activityId === ACTIVITY_ID,
  );
  if (!planDoc) {
    console.error("✗ 목요일 7회기(mt-2026-7-thu) 계획이 없습니다. scripts/seed-mt7-thu.ts 를 먼저 돌리세요.");
    process.exit(1);
  }
  const plan = planDoc.data() as LessonPlan;

  const original = plan.activity?.worksheet ?? [];
  const kept: WorksheetQuestion[] = [];
  for (const q of original) {
    const next: WorksheetQuestion = { ...q };
    if (next.linkUrlByGroup) {
      const picked = next.linkUrlByGroup[GROUP_KEY] ?? next.linkUrl;
      delete next.linkUrlByGroup;
      if (picked) next.linkUrl = picked;
    }
    kept.push(next);
  }

  const content = planContent(plan, kept);

  // 기본은 오늘(KST). --date=YYYY-MM-DD 를 주면 그 날짜로 연다(미리 다음 수업일로 개설할 때).
  const dateArg = process.argv.find((a) => a.startsWith("--date="))?.split("=")[1];
  const today = dateArg ?? new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const id = `${today}__${PERIOD}__${GROUP_KEY}`;
  const existing = await db.collection("classSessions").doc(id).get();

  if (existing.exists) {
    const s = existing.data() as { code: string; status: string };
    console.log(`이미 있습니다 - ${id} (코드 ${s.code}, ${s.status}). 덮어쓰지 않고 멈춥니다.`);
    process.exit(0);
  }

  const taken = new Set(
    (await db.collection("classSessions").get()).docs
      .map((d) => d.data() as { code?: string; status?: string; date?: string })
      .filter((s) => s.status !== "ended" || s.date === today)
      .map((s) => s.code),
  );
  let code = "";
  const reserved = new Set(
    (await db.collection("codeReservations").where("date", "==", today).get()).docs.map(
      (d) => String((d.data() as { code?: string }).code ?? ""),
    ),
  );
  for (let n = 11; n <= 99; n += 1) {
    if (!taken.has(String(n)) && !reserved.has(String(n))) {
      code = String(n);
      break;
    }
  }
  if (!code) {
    console.error("✗ 오늘 쓸 수 있는 수업 코드가 없습니다.");
    process.exit(1);
  }

  await db.collection("codeReservations").doc(`${today}__${code}`).set({
    date: today,
    code,
    createdAt: Date.now(),
  });

  await db.collection("classSessions").doc(id).set({
    lessonPlanId: planDoc.id,
    classNo: CLASS_NO,
    groupKey: GROUP_KEY,
    groupLabel: GROUP_LABEL,
    date: today,
    period: PERIOD,
    code,

    ...content,

    status: "scheduled",
    phase: "waiting",
    rehearsal: REHEARSAL,
    demo: false,
    teacherNote: "",
    startedAt: null,
    endedAt: null,
    createdAt: Date.now(),
  });

  console.log(
    `✓ ${GROUP_LABEL} ${PERIOD}교시 수업을 만들었습니다 (대기 상태${REHEARSAL ? " · rehearsal" : ""})`,
  );
  await report(id);
  process.exit(0);
}

async function report(id: string): Promise<void> {
  const back = (await db.collection("classSessions").doc(id).get()).data() as Record<string, any>;
  const act = back.activity ?? {};
  const po: string[] = back.phaseOrder ?? [];
  const labels: Record<string, string> = back.phaseLabels ?? {};
  console.log(`   ${id}`);
  console.log(`   수업 코드 ${back.code} · 상태 ${back.status} · 단계 ${back.phase} · rehearsal ${back.rehearsal}`);
  console.log(`   표준: 대기게임 ${back.game?.heading ? "있음(문제)" : "없음"} · freeNav ${back.freeNavigation ? "켬(문제)" : "끔"} · hideDoneButton ${back.hideDoneButton ? "켬" : "끔(문제)"} · 마음체크 ${back.moodCheckEnabled ? "켬" : "끔(문제)"} · mood 단계 ${po.includes("mood") ? "있음(문제)" : "없음"}`);
  console.log(`   감상 ${act.galleryEnabled ? "켬" : "끔"} · 나가는 칸 ${JSON.stringify(act.galleryAnswerKeys ?? [])} · 실명 ${act.galleryShowNames ? "예(문제)" : "아니오"} · 마음일기 ${back.reflectionPublic ? "공개(문제)" : "비공개"}`);
  console.log(`   흐름: ${po.map((ph) => labels[ph] ?? ph).join(" > ")}`);
  console.log("\n릴레이 그림: 대시보드에서 [모둠 나누기](접속 학생 기준) > 학생이 차례로 이어 그림 > [건너뛰기] > [공개].");
  console.log("STREAMS 동기화 개인전: 교사가 대시보드에서 숫자를 한 장씩 뽑음(30초 지나면 자동 배치) > 20장 후 등수 발표.");
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

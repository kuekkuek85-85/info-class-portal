/**
 * 「인간과 인공지능」 5차시 보충(동료 피드백 주고 고치기) · 목요일 2기 수업을 연다.
 *
 *   node --env-file=.env.local scripts/open-hai5b-thu2.ts                 (기본 2026-12-03 1교시)
 *   node --env-file=.env.local scripts/open-hai5b-thu2.ts 2026-12-03 1
 *   node --env-file=.env.local scripts/open-hai5b-thu2.ts 2026-12-03 1 --force
 *
 * 계획은 seed-hai5b-thu2.ts(hai105b-thu-2)가 심는다. 세션 ID 는 `${날짜}__${교시}__hai-thu-2`.
 * 상태 scheduled, 시작 단계 mood(대기 단계 없음 = 대기는 마음 체크인만), 되돌아가기는 계획 값(켬).
 *
 * --force: 이미 있는 세션의 스냅샷(활동지·단계 등)만 계획으로 다시 덮는다. 코드·상태·단계·출석은
 * 그대로 둔다. 교사가 캔바 링크를 나중에 주면 seed 를 다시 돌린 뒤 이것으로 반영한다.
 *
 * 코드는 안 쓰이는 두 자리를 골라 codeReservations 에 예약까지 한다 (open-hai5-tue2 와 같은 이유).
 * 계획에 분반별 주소 표(linkUrlByGroup)는 없지만, 혹시 있으면 이 분반 것만 남기고 표는 지운다.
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
    privateKey: requiredEnv("FIREBASE_PRIVATE_KEY").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore(app);
db.settings({ ignoreUndefinedProperties: true });

const PLAN_ID = "hai105b-thu-2";
const LESSON_NO = 105;
const GROUP_KEY = "hai-thu-2";
const GROUP_LABEL = "목요일 2기";
/** 데이터 통 번호. 2~5차시와 같아야 지난 답·앱·받은 피드백이 열린다 */
const CLASS_NO = 4;
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const FORCE = process.argv.includes("--force");
const DATE = args[0] ?? "2026-12-03";
const PERIOD = Number(args[1] ?? 1);
const SESSION_ID = `${DATE}__${PERIOD}__${GROUP_KEY}`;

async function pickCode(): Promise<string> {
  const live = await db.collection("classSessions").where("status", "in", ["scheduled", "active"]).get();
  const taken = new Set(live.docs.map((d) => String((d.data() as { code?: string }).code ?? "")));
  for (let n = 10; n <= 99; n += 1) {
    const code = String(n);
    if (taken.has(code)) continue;
    try {
      await db.collection("codeReservations").doc(`${DATE}__${code}`).create({ date: DATE, code, createdAt: Date.now() });
      return code;
    } catch {
      // 이미 예약된 코드다. 다음 것으로 넘어간다
    }
  }
  throw new Error("남은 코드가 없습니다. 끝난 수업을 정리해 주세요.");
}

async function main(): Promise<void> {
  const planDoc = await db.collection("lessonPlans").doc(PLAN_ID).get();
  if (!planDoc.exists) {
    console.error(`✗ 계획 ${PLAN_ID} 가 없습니다. 먼저 scripts/seed-hai5b-thu2.ts 를 돌리세요.`);
    process.exit(1);
  }
  const p = planDoc.data() as Record<string, unknown>;

  const activity = p.activity as { worksheet?: Record<string, unknown>[] } & Record<string, unknown>;
  const worksheet = (activity?.worksheet ?? []).map((q) => {
    const byGroup = q.linkUrlByGroup as Record<string, string> | undefined;
    if (!byGroup) return q;
    const rest = { ...q };
    delete rest.linkUrlByGroup;
    const picked = byGroup[GROUP_KEY];
    return picked ? { ...rest, linkUrl: picked } : rest;
  });

  const snapshot = {
    lessonPlanId: PLAN_ID,
    lessonNo: LESSON_NO,
    title: p.title,
    activity: { ...activity, worksheet },
    moodCheckEnabled: p.moodCheckEnabled,
    game: p.game,
    gameExplainer: p.gameExplainer,
    progress: p.progress,
    assessment: p.assessment,
    video: p.video,
    reflectionQuestions: p.reflectionQuestions,
    reflectionPublic: p.reflectionPublic,
    phaseOrder: p.phaseOrder,
    phaseLabels: p.phaseLabels ?? {},
    focusExempt: p.focusExempt ?? [],
  };

  const ref = db.collection("classSessions").doc(SESSION_ID);
  const existing = await ref.get();
  if (existing.exists && !FORCE) {
    const s = existing.data() as { code: string; status: string; phase: string };
    console.log(`이미 있습니다 - ${SESSION_ID}  코드 ${s.code}  ${s.status}  단계 ${s.phase} (스냅샷만 다시 덮으려면 --force)`);
    process.exit(0);
  }

  if (existing.exists) {
    // 스냅샷만. 코드·상태·단계·되돌아가기·시작/종료 시각·메모는 그대로
    await ref.update(snapshot);
  } else {
    const code = await pickCode();
    await ref.set({
      id: SESSION_ID,
      ...snapshot,
      classNo: CLASS_NO,
      groupKey: GROUP_KEY,
      groupLabel: GROUP_LABEL,
      date: DATE,
      period: PERIOD,
      code,
      status: "scheduled",
      // 대기 단계 없이 마음 체크인부터 (phaseOrder 에 waiting 이 없다)
      phase: "mood",
      rehearsal: false,
      teacherNote: "",
      startedAt: null,
      endedAt: null,
      videoPrompts: [],
      freeNavigation: p.freeNavigation ?? false,
    });
  }

  const back = (await ref.get()).data() as Record<string, unknown>;
  const dumped = JSON.stringify(back.activity);
  const tokens = Object.keys(process.env)
    .filter((k) => k.startsWith("CANVA_INVITE"))
    .map((k) => (process.env[k] ?? "").match(/token=([^&]+)/)?.[1] ?? "")
    .filter(Boolean);
  const act = back.activity as { peerAssign?: string; peerCount?: number; galleryAssignedOnly?: boolean };
  console.log(`✓ ${existing.exists ? "스냅샷 갱신" : "열림"}  ${SESSION_ID}`);
  console.log(`  ${DATE} ${PERIOD}교시 · ${GROUP_LABEL} · ${back.title}`);
  console.log(`  수업 코드  ${back.code}`);
  console.log(`  상태 ${back.status} · 단계 ${back.phase} · 되돌아가기 ${back.freeNavigation ? "켬" : "끔"}`);
  console.log(`  단계 순서  ${(back.phaseOrder as string[]).join(" → ")}`);
  console.log(`  동료 검토  배정 ${act.peerAssign} ${act.peerCount}편 · ${act.galleryAssignedOnly ? "배정만 노출" : "자유 선택 포함"}`);
  console.log(`  캔바 버튼  ${/"linkUrl"/.test(dumped) ? "있음" : "없음"} · 초대 토큰 실림 ${tokens.some((t) => dumped.includes(t)) || dumped.includes("brand/join") ? "예 <- 확인" : "아니오"}`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

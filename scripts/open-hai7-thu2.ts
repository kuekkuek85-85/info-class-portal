/**
 * 「인간과 인공지능」 7차시 발표 (1) · 목요일 2기 수업을 연다 (계획 hai107-thu-2).
 *
 *   node --env-file=.env.local scripts/open-hai7-thu2.ts                 (기본 2026-12-17 1교시)
 *   node --env-file=.env.local scripts/open-hai7-thu2.ts 2026-12-17 1
 *   node --env-file=.env.local scripts/open-hai7-thu2.ts 2026-12-17 1 --force   (스냅샷만 다시 덮기)
 *
 * scheduled 로만 연다. 시작은 교사가 한다. --force 는 코드·상태·단계·출석·발표자 목록을 건드리지 않는다.
 * 7차는 캔바 단계가 없어 초대 주소를 싣지 않는다(linkUrlByGroup 이 있으면 지운다).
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

const PLAN_ID = "hai107-thu-2";
const LESSON_NO = 107;
const GROUP_KEY = "hai-thu-2";
const GROUP_LABEL = "목요일 2기";
/** 데이터 통 번호. 2~6차시와 같아야 6차 앱 링크·슬라이드·대본이 열린다 */
const CLASS_NO = 4;
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const FORCE = process.argv.includes("--force");
const DATE = args[0] ?? "2026-12-17";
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
    console.error(`✗ 계획 ${PLAN_ID} 가 없습니다. 먼저 scripts/seed-hai7-thu2.ts 를 돌리세요.`);
    process.exit(1);
  }
  const p = planDoc.data() as Record<string, unknown>;
  const activity = p.activity as { worksheet?: Record<string, unknown>[] } & Record<string, unknown>;
  const worksheet = (activity?.worksheet ?? []).map((q) => {
    if (!q.linkUrlByGroup) return q;
    const rest = { ...q };
    delete rest.linkUrlByGroup;
    return rest;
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
    presentationPhase: p.presentationPhase,
    presentPrimary: p.presentPrimary,
    // 휴대폰 수업(12/17): 체크인 뒤 기다리는 동안 화면이 꺼져도 이탈로 세지 않게 mood 를 더한다
    focusExempt: Array.from(new Set([...((p.focusExempt as string[] | undefined) ?? []), "mood"])),
    // 12/16 교사: 게시 링크 문제 2명(김선호·임주완)은 7차시 추첨에서 빼고 8차시 맨 앞에 뽑는다 (김도현은 7차시 추첨에 넣음)
    presentExcludeIds: ["10203", "10424"],
    // 링크 다시 받기 대상 없음 (12/16 김도현은 교사가 다시 열어 보니 잘 열림). --force 때 옛 값을 비우려고 빈 배열로 둔다
    appLinkRecheckIds: [],
  };

  const ref = db.collection("classSessions").doc(SESSION_ID);
  const existing = await ref.get();
  if (existing.exists && !FORCE) {
    const s = existing.data() as { code: string; status: string; phase: string };
    console.log(`이미 있습니다 - ${SESSION_ID}  코드 ${s.code}  ${s.status}  단계 ${s.phase} (스냅샷만 다시 덮으려면 --force)`);
    process.exit(0);
  }

  if (existing.exists) {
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
      // 대기 화면 = 마음 체크인만. phaseOrder 에 waiting 이 없다
      phase: "mood",
      rehearsal: false,
      teacherNote: "",
      startedAt: null,
      endedAt: null,
      videoPrompts: [],
      freeNavigation: p.freeNavigation ?? false,
      // 화요일 2기 12/15 방식: 전원 「내 앱 최종 확인」 팝업, 추첨 때 [맞아요] 먼저.
      // 링크 없는 학생 콕 집기(linkPromptStudentIds)·다음 시간 고정(presentExcludeIds)은 교사 확인 뒤 따로 넣는다.
      appLinkConfirm: true,
    });
  }

  const back = (await ref.get()).data() as Record<string, unknown>;
  const dumped = JSON.stringify(back);
  const live = await db.collection("classSessions").where("status", "in", ["scheduled", "active"]).get();
  const clash = live.docs.filter((d) => d.id !== SESSION_ID && String(d.data().code) === String(back.code)).map((d) => d.id);
  console.log(`✓ ${existing.exists ? "스냅샷 갱신" : "열림"}  ${SESSION_ID}`);
  console.log(`  ${DATE} ${PERIOD}교시 · ${GROUP_LABEL} · ${back.title}`);
  console.log(`  수업 코드  ${back.code} · 같은 코드 쓰는 진행 중 세션 ${clash.length ? clash.join(", ") + " <- 문제" : "없음"}`);
  console.log(`  상태 ${back.status} · 단계 ${back.phase} · 되돌아가기 ${back.freeNavigation ? "켬" : "끔"}`);
  console.log(`  단계 순서  ${(back.phaseOrder as string[]).join(" → ")} · 발표 단계 ${back.presentationPhase} · 자료 ${back.presentPrimary}`);
  console.log(`  긴 대쉬  ${new RegExp("[" + String.fromCharCode(0x2014, 0x2013) + "]").test(String(dumped)) ? "있음 <- 문제" : "없음"} · 캔바 링크 ${/"linkUrl"|brand\/join/.test(dumped) ? "있음 <- 확인" : "없음"}`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

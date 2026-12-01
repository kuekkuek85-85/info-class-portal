/**
 * 수행평가 보충(미실시·미흡 학생) 세션 열기 - 반이 섞인 명단 기반(groupKey) 세션.
 *
 *   node --env-file=.env.local scripts/open-pa-retest.ts --key pa1-report --plan GXheVsJMqZUHLLcgAlNK \
 *     --label "수행평가1 보충 · 리포트 ①" --students <명단.json> --date 2026-12-02 --period 9          (미리 보기)
 *   ... 같은 인자 + --write                                                                     (실제로 연다)
 *
 * ## 왜 groupKey 세션인가
 *  · 반이 섞인다. 정규 세션(반 번호)은 학번의 반과 세션의 반이 다르면 입장을 막는다(identify).
 *    groupKey 세션은 반 검사를 건너뛰고, 대시보드 명단은 enrollments(groupKey) 로 보인다.
 *  · 답은 계획(plan)의 활동 통(activityId) 그대로 쌓인다(activityIdFor). 그래서 채점·생기부 화면이
 *    원래 차시 답과 같은 문서(artifacts/<activityId>__학번)를 그대로 읽는다. 리허설(rehearsal)로 열면
 *    활동 통에 __rehearsal 이 붙어 따로 쌓이므로 **rehearsal:false** 로 연다.
 *  · 활동 통이 하나뿐이라 활동이 다르면(리포트 ① career-plan / 2부 digital-ethics) 세션을 따로 연다.
 *
 * ## 답안 문서가 아직 없는 학생
 *  세션에서 처음 저장하면 ensureArtifact 가 세션의 classNo 로 문서를 만든다. 반이 섞인 세션이라
 *  그 값이 학생의 반과 다를 수 있어, **문서가 없는 학생만** 학번의 반으로 빈 문서를 미리 만든다.
 *  이미 있는 문서는 건드리지 않는다.
 *
 * ## 시간
 *  교시를 9·10 처럼 시각표에 없는 번호로 열면, 교사가 「시작」을 누른 뒤 6시간 동안 열려 있다
 *  (db.ts AUTO_CLOSE_MS). 수업 중(2·3·5·6교시)에 쓰는 것과 방과 후용을 따로 열어 두면 된다.
 *
 * 명단 파일은 {"<key>": ["10101", ...]} 꼴(학번만, 이름 없음). 수행평가2 보충도 --key·--plan 만 바꿔 쓴다.
 */

import { readFileSync } from "node:fs";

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

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  if (fallback !== undefined) return fallback;
  console.error(`✗ --${name} 가 필요합니다.`);
  process.exit(1);
}

const KEY = arg("key");
const PLAN_ID = arg("plan");
const LABEL = arg("label");
const DATE = arg("date");
const PERIOD = Number(arg("period", "9"));
const STUDENTS_FILE = arg("students");
const WRITE = process.argv.includes("--write");

async function pickCode(): Promise<string> {
  const live = await db.collection("classSessions").where("status", "in", ["scheduled", "active"]).get();
  const taken = new Set(live.docs.map((d) => String((d.data() as { code?: string }).code ?? "")));
  for (let n = 15; n <= 99; n += 1) {
    const code = String(n);
    if (taken.has(code)) continue;
    try {
      await db.collection("codeReservations").doc(`${DATE}__${code}`).create({ date: DATE, code, createdAt: Date.now() });
      return code;
    } catch {
      /* 이미 예약됨 */
    }
  }
  throw new Error("남은 코드가 없습니다.");
}

async function main(): Promise<void> {
  const ids: string[] = (JSON.parse(readFileSync(STUDENTS_FILE, "utf8")) as Record<string, string[]>)[KEY] ?? [];
  if (ids.length === 0) throw new Error(`명단에 ${KEY} 가 없습니다.`);
  if (ids.some((id) => !/^\d{5}$/.test(id) || Number(id.slice(3)) >= 30)) throw new Error("학번 형식이 아니거나 테스트 좌석(30번 이상)이 섞여 있습니다.");

  const planDoc = await db.collection("lessonPlans").doc(PLAN_ID).get();
  if (!planDoc.exists) throw new Error(`계획 ${PLAN_ID} 가 없습니다.`);
  const { createdAt: _c, updatedAt: _u, ...plan } = planDoc.data() as Record<string, unknown> & { activity: { activityId: string; year?: number } };
  void _c;
  void _u;
  const activityId = plan.activity.activityId;
  const sessionId = `${DATE}__${PERIOD}__${KEY}`;

  const missing: string[] = [];
  for (const id of ids) {
    const a = await db.collection("artifacts").doc(`${activityId}__${id}`).get();
    if (!a.exists) missing.push(id);
  }
  const existing = await db.collection("classSessions").doc(sessionId).get();
  console.log(`세션 ${sessionId} (${existing.exists ? "이미 있음" : "새로"}) · 계획 L${plan.lessonNo} ${plan.title}`);
  console.log(`활동 통 ${activityId} · 명단 ${ids.length}명 · 답안 문서 없는 학생 ${missing.length}명(학번의 반으로 빈 문서를 만든다)`);
  if (!WRITE) {
    console.log("미리 보기입니다. --write 를 붙이면 엽니다.");
    process.exit(0);
  }
  if (existing.exists) {
    const s = existing.data() as { code: string; status: string };
    console.log(`· 이미 열려 있음 - 코드 ${s.code} (${s.status})`);
    process.exit(0);
  }

  // 명단(대시보드에 보이는 학생)
  const now = Date.now();
  for (const id of ids) {
    await db.collection("enrollments").doc(`${KEY}__${id}`).set({ groupKey: KEY, groupLabel: LABEL, studentId: id, createdAt: now }, { merge: true });
  }
  // 답안 문서가 없는 학생만 학번의 반으로 빈 문서
  for (const id of missing) {
    await db.collection("artifacts").doc(`${activityId}__${id}`).create({
      activityId,
      studentId: id,
      classNo: Number(id.slice(1, 3)),
      place: "",
      year: plan.activity.year ?? 2036,
      strokes: [],
      texts: [],
      answers: {},
      traits: [],
      sources: { site: "", ai: "" },
      status: "draft",
      hidden: false,
      saveRev: 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  const code = await pickCode();
  await db.collection("classSessions").doc(sessionId).set({
    ...plan,
    lessonPlanId: PLAN_ID,
    title: `${LABEL} - ${plan.title as string}`,
    classNo: 1,
    groupKey: KEY,
    groupLabel: LABEL,
    // 원래 반 활동 통을 그대로 쓰므로, 작품 목록을 반 전체가 아니라 명단·출석으로 좁힌다(db.ts listSessionArtifacts)
    rosterOnly: true,
    date: DATE,
    period: PERIOD,
    code,
    status: "scheduled",
    // 보충이라 바로 쓰는 단계에서 시작한다. 마음 체크인은 끈다(정규 수업 중 짧게 들어오는 학생이 많다).
    phase: "worksheet",
    phaseOrder: ["waiting", "worksheet", "reflection"],
    moodCheckEnabled: false,
    freeNavigation: false,
    rehearsal: false,
    teacherNote: "",
    startedAt: null,
    endedAt: null,
    createdAt: now,
    videoPrompts: [],
  });
  console.log(`✓ ${sessionId} 수업 코드 ${code} (scheduled - 교사 화면에서 시작하면 6시간 열림)`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

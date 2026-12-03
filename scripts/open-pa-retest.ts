/**
 * 수행평가 보충(결석 학생) 세션 열기 - 반이 섞인 명단 세션, 코드 하나로 여러 part(활동 통)를 오간다.
 *
 *   node --env-file=.env.local scripts/open-pa-retest.ts --key pa1 --label "수행평가1 보충" \
 *     --date 2026-12-02 --period 9 --students <명단.json> \
 *     --part "report=GXheVsJMqZUHLLcgAlNK=리포트 ① (7·8차)" --part "ethics=Y2MzcMWmLlJWDEhHCo0w=리포트 2부 (11차)"   (미리 보기)
 *   ... 같은 인자 + --write                                                                                    (실제로 연다)
 *
 * 명단 파일: {"report": ["10111", ...], "ethics": [...]} - part 키마다 학번만(이름 없음).
 *
 * ## 구조
 *  · 세션 하나에는 활동 통(activityId)이 하나뿐이다. 그래서 part 마다 세션 문서를 두고
 *    (`날짜__교시__<key>-<part>`), **코드는 첫 part 에만** 준다. 학생은 첫 part 로 들어와 화면 위
 *    「보충할 part 를 골라요」 단추로 오간다(/api/student/switch-part, types.ts partSessions).
 *  · 답은 각 part 계획의 원래 활동 통에 쌓인다(rehearsal:false). 채점·생기부·작품 목록이 원래 차시와
 *    같은 문서(artifacts/<activityId>__학번)를 읽는다.
 *  · groupKey(명단 세션)라 반 검사를 건너뛰고, 명단(enrollments, groupKey=<key>)은 모든 part 의 합집합.
 *    rosterOnly 라 작품 목록은 명단·출석 학생만 보인다.
 *  · 답안 문서가 없는 학생만 학번의 반으로 빈 문서를 미리 만든다(세션 classNo 로 잘못 만들어지지 않게).
 *  · 교시 9·10 처럼 시각표에 없는 번호는 시작(첫 학생 입장) 뒤 6시간 열린다(db.ts AUTO_CLOSE_MS).
 *  · 이미 있는 세션은 코드·상태를 그대로 두고 명단·part 정보만 고친다.
 *
 * 수행평가2 보충도 --key·--part 만 바꿔 쓴다.
 *
 * ## 단계가 여러 개인 계획 (수행평가2 보충, 2026-12-04)
 *  · 기본은 「대기 → 활동지 → 성찰」 세 단계로 고정한다(수행평가1 처럼 활동지 한 단계에 다 있는 계획).
 *  · --plan-phases : 계획의 단계 순서(phaseOrder)를 그대로 쓰고, 대기 다음 첫 단계에서 시작한다
 *    (35차처럼 ①~⑥ · 마무리가 단계로 나뉜 계획). 이때 마음 체크인은 그대로 끈다.
 *  · --free-nav : 되돌아가기(단계 자유 이동)를 켠다. 선생님 없이 하루 종일 혼자 하는 보충에서
 *    학생이 단계를 넘어가려면 필요하다(이 세션만, 교사 결정).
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
function args(name: string): string[] {
  const out: string[] = [];
  process.argv.forEach((v, i) => {
    if (v === `--${name}` && process.argv[i + 1]) out.push(process.argv[i + 1]);
  });
  return out;
}

const KEY = arg("key");
const LABEL = arg("label");
const DATE = arg("date");
const PERIOD = Number(arg("period", "9"));
const STUDENTS_FILE = arg("students");
const WRITE = process.argv.includes("--write");
const PLAN_PHASES = process.argv.includes("--plan-phases");
const FREE_NAV = process.argv.includes("--free-nav");
const PARTS = args("part").map((p) => {
  const [part, planId, ...rest] = p.split("=");
  return { part, planId, label: rest.join("=") };
});
if (PARTS.length === 0) {
  console.error("✗ --part 가 하나 이상 필요합니다.");
  process.exit(1);
}

/**
 * 시작 단계와 단계 순서. --plan-phases 면 계획 순서 그대로, 아니면 대기 → 활동지 → 성찰.
 * 되돌아가기는 교사 단계(phase)까지만 열리므로, --free-nav 와 함께면 phase 를 마지막 단계로 두어
 * 모든 단계를 열고 학생 화면은 첫 단계(freeStartPhase)에서 시작한다.
 */
function phasesOf(plan: Record<string, unknown>): { phase: string; phaseOrder: string[]; freeStartPhase?: string } {
  const order = Array.isArray(plan.phaseOrder) ? (plan.phaseOrder as string[]) : [];
  if (!PLAN_PHASES || order.length === 0) return { phase: "worksheet", phaseOrder: ["waiting", "worksheet", "reflection"] };
  const steps = order.filter((ph) => ph !== "waiting" && ph !== "mood" && ph !== "done");
  const first = steps[0] ?? "worksheet";
  if (FREE_NAV) return { phase: steps[steps.length - 1] ?? first, phaseOrder: order, freeStartPhase: first };
  return { phase: first, phaseOrder: order };
}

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
  const lists = JSON.parse(readFileSync(STUDENTS_FILE, "utf8")) as Record<string, string[]>;
  for (const { part } of PARTS) {
    const ids = lists[part] ?? [];
    if (ids.length === 0) throw new Error(`명단에 ${part} 가 없습니다.`);
    if (ids.some((id) => !/^\d{5}$/.test(id) || Number(id.slice(3)) >= 30)) throw new Error("학번 형식이 아니거나 테스트 좌석(30번 이상)이 섞여 있습니다.");
  }
  const union = [...new Set(PARTS.flatMap(({ part }) => lists[part]))].sort();

  const plans = [];
  for (const p of PARTS) {
    const doc = await db.collection("lessonPlans").doc(p.planId).get();
    if (!doc.exists) throw new Error(`계획 ${p.planId} 가 없습니다.`);
    const { createdAt: _c, updatedAt: _u, ...plan } = doc.data() as Record<string, unknown> & { activity: { activityId: string; year?: number } };
    void _c;
    void _u;
    const missing: string[] = [];
    for (const id of lists[p.part]) {
      if (!(await db.collection("artifacts").doc(`${plan.activity.activityId}__${id}`).get()).exists) missing.push(id);
    }
    const sessionId = `${DATE}__${PERIOD}__${KEY}-${p.part}`;
    const existing = (await db.collection("classSessions").doc(sessionId).get()).data() as { code?: string; status?: string } | undefined;
    plans.push({ ...p, plan, missing, sessionId, existing });
    const ph = phasesOf(plan);
    console.log(`${sessionId} ${existing ? `(있음, 코드 ${existing.code || "-"} ${existing.status})` : "(새로)"} · L${plan.lessonNo} ${plan.activity.activityId} · ${p.label} 명단 ${lists[p.part].length}명 · 빈 문서 만들 학생 ${missing.length}명 · 교사 단계 ${ph.phase} · 학생 시작 ${ph.freeStartPhase ?? ph.phase} · 단계 ${ph.phaseOrder.join(">")} · 되돌아가기 ${FREE_NAV ? "켬" : "끔"}`);
  }
  // 예전 명단 중 이번에 빠지는 학생 (지우기 전에 기록이 있는지 본다)
  const oldRows = await db.collection("enrollments").where("groupKey", "==", KEY).get();
  const dropped = oldRows.docs.map((d) => (d.data() as { studentId: string }).studentId).filter((id) => !union.includes(id));
  console.log(`명단 ${union.length}명 (part 합집합) · 명단에서 빠지는 학생 ${dropped.length}명`);
  if (!WRITE) {
    console.log("미리 보기입니다. --write 를 붙이면 엽니다.");
    process.exit(0);
  }

  const now = Date.now();
  for (const d of oldRows.docs) if (dropped.includes((d.data() as { studentId: string }).studentId)) await d.ref.delete();
  for (const id of union) {
    await db.collection("enrollments").doc(`${KEY}__${id}`).set({ groupKey: KEY, groupLabel: LABEL, studentId: id, createdAt: now }, { merge: true });
  }

  const partSessions = plans.map((p) => ({ sessionId: p.sessionId, label: p.label, roster: lists[p.part] }));
  for (const [i, p] of plans.entries()) {
    for (const id of p.missing) {
      await db.collection("artifacts").doc(`${p.plan.activity.activityId}__${id}`).create({
        activityId: p.plan.activity.activityId,
        studentId: id,
        classNo: Number(id.slice(1, 3)),
        place: "",
        year: p.plan.activity.year ?? 2036,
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
    const common = {
      groupKey: KEY,
      groupLabel: `${LABEL} · ${p.label}`,
      // 원래 반 활동 통을 그대로 쓰므로, 작품 목록을 반 전체가 아니라 명단·출석으로 좁힌다(db.ts listSessionArtifacts)
      rosterOnly: true,
      partSessions,
    };
    const ref = db.collection("classSessions").doc(p.sessionId);
    if (p.existing) {
      await ref.set(common, { merge: true });
      console.log(`↻ ${p.sessionId} 명단·part 정보만 고침 (코드 ${p.existing.code || "-"} · ${p.existing.status})`);
      continue;
    }
    // 코드는 첫 part 에만. 나머지는 학생이 part 단추로만 들어온다(첫 입장 때 시작 상태가 된다)
    const code = i === 0 ? await pickCode() : "";
    await ref.set({
      ...p.plan,
      lessonPlanId: p.planId,
      title: `${LABEL} - ${p.label}`,
      classNo: 1,
      date: DATE,
      period: PERIOD,
      code,
      status: "scheduled",
      // 보충이라 바로 쓰는 단계에서 시작한다. 마음 체크인은 끈다(정규 수업 중 짧게 들어오는 학생이 많다).
      ...phasesOf(p.plan),
      moodCheckEnabled: false,
      freeNavigation: FREE_NAV,
      rehearsal: false,
      teacherNote: "",
      startedAt: null,
      endedAt: null,
      createdAt: now,
      videoPrompts: [],
      ...common,
    });
    console.log(`✓ ${p.sessionId} ${code ? `수업 코드 ${code}` : "(코드 없음 - part 단추로 들어옴)"}`);
  }
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

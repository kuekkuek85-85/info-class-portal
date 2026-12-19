import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { listArtifacts, listReflections } from "./db";
import {
  buildCommentPrompt,
  capComment,
  ELECTIVE_COMMENT_MAX,
  INFO_COMMENT_MAX,
  isSensitiveSubject,
  levelLine,
  maskNames,
  MT_SHAREABLE_KEYS,
  styleIssues,
  haiFinalAppRef,
  haiNamesToAvoid,
  summarizeHaiStages,
  varyHaiToolWord,
  haiEasyWords,
  summarizeInfoPerformance,
  summarizeMtDomains,
  type Level,
  type StudentSessionRecord,
  type SubjectScope,
} from "./record-comment-core";
import { answersOf, type Artifact, type ClassSession, type Reflection } from "./types";

/**
 * 세특(세부특기사항) 초안 생성: 학생 기록 수집 + Gemini 호출.
 *
 * ## 학번·이름은 AI 로 보내지 않는다
 *
 * Gemini 에 가는 것은 `summarizeForPrompt` 가 만든 요약 문자열(차시 제목·활동 이름·
 * 학생이 쓴 글)뿐이다. 학번과 이름은 이 파일에서 프롬프트에 닿지 않는다.
 * 학생이 글 속에 직접 쓴 이름(정보 기사 주인공 등)은 `maskNames` 로 가리고 보낸다.
 *
 * ## 마음톡톡은 학생 글을 읽지 않는다
 *
 * 감정 글이 있는 과목이라 `sensitive` 요약(제목·활동 이름·작성 여부만)을 쓴다.
 * 여기서 따로 프롬프트를 만들지 않는다 — 요약을 거치는 길 하나만 둔다.
 *
 * ## 실패해도 교사는 빈칸만 본다
 *
 * Gemini 가 실패하면 예외를 던지지 않고 빈 문구를 돌려준다(라우트가 "오류, 다시 시도"로
 * 알리고 저장하지 않는다). 과목 구분 없이 같다. 자료가 없으면 아예 부르지 않는다 - 없는
 * 활동을 지어내지 않게 하려는 것이다.
 */

/**
 * Gemini 호출 한 건의 제한 시간.
 *
 * 수업 중 학생 1명이 부르는 ai-review(12초)보다 길게 둔다. 세특 생성은 활동 기록 전체를
 * 요약해 보내므로 프롬프트가 크고(코딩 차시를 코드까지 다 쓴 학생은 2만 자를 넘겨 혼자서도
 * 8초쯤 걸린다), 게다가 한 번에 4명씩 동시에 부르는 일괄 생성이라 12초로는 가장 기록이 큰
 * 학생이 거의 매번 걸려 "오류"로 떨어졌다. 일괄 상한(route.ts maxDuration 300초)에 비하면
 * 여유가 크다 — 느린 학생은 소수이고 대부분 몇 초 안에 끝난다.
 */
// 2026-12-16: 주제선택 4영역 형식은 응답이 9~24초 걸려(4명 동시) 25초에 자주 걸렸다 → 45초.
// 학생 22명이면 6묶음 x 45초 = 270초로 maxDuration(300초) 안에 든다.
const TIMEOUT_MS = 45_000;
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";

/**
 * 세특 문구에 쓸 수 있는 서술형 문항 종류.
 * 점수·그림·게임·계산 결과 같은 비서술 종류는 일부러 뺀다 (allowlist).
 */
const DESCRIPTIVE_KINDS: ReadonlySet<string> = new Set([
  "text",
  "long",
  "choice",
  "multi",
  "list",
  "cloze",
]);

/** 답이 아닌 안내·되짚기 칸 (선택과목 참여 근거에서 뺀다) */
const NON_ANSWER_KINDS: ReadonlySet<string> = new Set(["note", "echo", "teacher_note", "received_feedback", "case_story"]);

/** 활동 이름으로 프롬프트에 넣는 문항 라벨의 길이·개수 상한 */
const MAX_LABELS = 4;
const MAX_LABEL_CHARS = 30;


function shortLabel(label: string): string {
  const t = label.trim().replace(/\s+/g, " ");
  return t.length > MAX_LABEL_CHARS ? `${t.slice(0, MAX_LABEL_CHARS)}…` : t;
}

/** 세션 하나를 읽어 온 결과. 학생 수와 무관하게 세션당 한 번만 만든다 */
interface SessionData {
  session: ClassSession;
  reflections: Reflection[];
  artifacts: Artifact[];
}

/**
 * 범위 안 세션들의 성찰·활동지를 세션당 한 번씩만 읽는다. 차시 오름차순.
 * 같은 활동지(activityId)를 여러 세션이 쓰면 그것도 한 번만 읽는다.
 */
async function loadSessionData(inScopeSessions: ClassSession[]): Promise<SessionData[]> {
  const cache = new Map<string, Promise<Artifact[]>>();
  const artifactsOf = (activityId: string, classNo: ClassSession["classNo"]) => {
    const key = `${activityId}__${classNo}`;
    let hit = cache.get(key);
    if (!hit) {
      hit = listArtifacts(activityId, classNo);
      cache.set(key, hit);
    }
    return hit;
  };

  const sessions = [...inScopeSessions].sort((a, b) => a.lessonNo - b.lessonNo);
  return Promise.all(
    sessions.map(async (session) => {
      const activityId = session.activity?.activityId;
      const [reflections, artifacts] = await Promise.all([
        listReflections(session.id),
        activityId ? artifactsOf(activityId, session.classNo) : Promise.resolve([] as Artifact[]),
      ]);
      return { session, reflections, artifacts };
    }),
  );
}

/** 이미 읽어 둔 세션 데이터에서 한 학생의 한 차시 기록을 메모리로 조립한다 (읽기 없음) */
function recordOf(data: SessionData, studentId: string, sensitive: boolean): StudentSessionRecord {
  const { session, reflections, artifacts } = data;
  const questions = (session.activity?.worksheet ?? []).filter((q) => DESCRIPTIVE_KINDS.has(q.kind));

  const reflectionAnswers = reflections
    .filter((r) => r.studentId === studentId)
    .flatMap((r) => answersOf(r))
    .filter((a) => a.trim().length > 0);

  const artifact = artifacts.find((a) => a.studentId === studentId);
  const worksheetAnswers = artifact
    ? questions
        .map((q) => ({ key: q.key, label: q.label, value: (artifact.answers?.[q.key] ?? "").trim() }))
        .filter((w) => w.value.length > 0)
    : [];

  // 바이브 코딩 기록: 마지막 코드와 다듬은 횟수만 (코드 원문은 analyzeMakecode 로만 쓰고 AI 로 보내지 않는다)
  const vibe = artifact && !sensitive
    ? (session.activity?.worksheet ?? [])
        .filter((q) => q.kind === "vibe_code")
        .flatMap((q) => {
          try {
            const log = JSON.parse(artifact.answers?.[q.key] ?? "") as {
              entries?: { code?: string; from?: string }[];
            };
            const entries = (log.entries ?? []).filter((e) => typeof e.code === "string" && e.code.trim());
            const last = entries.at(-1);
            return last
              ? [{ key: q.key, code: last.code as string, tries: entries.length, mine: entries.some((e) => e.from === "mine") }]
              : [];
          } catch {
            return [];
          }
        })
    : [];

  // 선택과목 근거: 채운 칸(종류 무관)과 글 길이만. 값은 담지 않는다
  const filled = artifact
    ? (session.activity?.worksheet ?? [])
        .filter((q) => !NON_ANSWER_KINDS.has(q.kind) && !q.key.startsWith("_"))
        .map((q) => ({ key: q.key, kind: q.kind, raw: (artifact.answers?.[q.key] ?? "").trim() }))
        .filter((f) => f.raw.length > 0)
        .map((f) => ({ key: f.key, kind: f.kind, len: f.raw.length }))
    : [];
  // 주제선택: 감정이 아닌 의견형 칸만 값을 들고 간다 (그 밖의 글은 메모리에도 싣지 않는다)
  const shared = artifact && sensitive
    ? filled
        .filter((f) => MT_SHAREABLE_KEYS.has(f.key))
        .map((f) => ({ key: f.key, value: (artifact.answers?.[f.key] ?? "").trim() }))
    : [];
  // 진로탐색: 친구 앱 평가 수 (pe_학번 칸)
  const peerReviews = artifact && !sensitive
    ? Object.entries(artifact.answers ?? {}).filter(([k, v]) => k.startsWith("pe_") && String(v ?? "").trim()).length
    : 0;
  // 진로탐색: 발표했는가 (이 차시 발표자 명단, 또는 친구들에게 받은 평가 수) - 2026-12-19 교사
  const presented = !sensitive && (session.presenters ?? []).some((p) => p.studentId === studentId);
  const peerReceived = sensitive
    ? 0
    : artifacts.filter((a) => a.studentId !== studentId && String(a.answers?.[`pe_${studentId}`] ?? "").trim()).length;

  return {
    lessonNo: session.lessonNo,
    title: session.title,
    activityId: session.activity?.activityId,
    ...(vibe.length > 0 ? { vibe } : {}),
    ...(filled.length > 0 ? { filled } : {}),
    ...(shared.length > 0 ? { shared } : {}),
    ...(peerReviews > 0 ? { peerReviews } : {}),
    ...(presented ? { presented } : {}),
    ...(peerReceived > 0 ? { peerReceived } : {}),
    activityLabels: questions.slice(0, MAX_LABELS).map((q) => shortLabel(q.label)),
    written: reflectionAnswers.length > 0 || worksheetAnswers.length > 0 || filled.length > 0,
    // 민감 과목은 작성 여부만 남기고 학생 글은 메모리에도 들고 나가지 않는다
    reflectionAnswers: sensitive ? [] : reflectionAnswers,
    worksheetAnswers: sensitive ? [] : worksheetAnswers,
  };
}

/**
 * 이미 범위(scope)로 거른 세션들에서 한 학생의 기록을 모은다. 차시 오름차순.
 * 거르기는 호출자(sessionInScope)가 한다. scope 는 민감 과목(마음톡톡) 여부를 가르는 데만 쓴다.
 */
export async function gatherStudentRecords(
  scope: SubjectScope,
  studentId: string,
  inScopeSessions: ClassSession[],
): Promise<StudentSessionRecord[]> {
  const sensitive = isSensitiveSubject(scope);
  const data = await loadSessionData(inScopeSessions);
  return data.map((d) => recordOf(d, studentId, sensitive));
}

/**
 * 여러 학생의 기록을 한 번에 모은다. 세션당 성찰·활동지를 **한 번만** 읽고
 * 메모리에서 학생별로 나눈다 (학생마다 gatherStudentRecords 를 부르면 읽기가 학생 수배로 늘어난다).
 * 요청한 학생은 모두 키가 있고, 값은 차시마다 하나씩이다 (작성 안 했으면 written=false).
 */
export async function gatherRecordsForStudents(
  scope: SubjectScope,
  studentIds: string[],
  inScopeSessions: ClassSession[],
): Promise<Map<string, StudentSessionRecord[]>> {
  const sensitive = isSensitiveSubject(scope);
  const data = await loadSessionData(inScopeSessions);
  const result = new Map<string, StudentSessionRecord[]>();
  for (const studentId of new Set(studentIds)) {
    result.set(
      studentId,
      data.map((d) => recordOf(d, studentId, sensitive)),
    );
  }
  return result;
}

/** 문체 검사에 걸렸을 때 다시 쓰게 하는 횟수 상한 */
const MAX_REWRITES = 2;

/** Gemini 를 한 번 부른다. 던지지 않고 문구 또는 null(실패) 을 돌려준다 */
async function callGemini(prompt: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          // thinkingBudget: 0 - 생각 단계를 끈다(포털의 다른 AI 호출과 같게). 켜 두면 한 번에 25~45초가 걸려
          // TIMEOUT_MS 에 자주 걸렸다. 끄면 3초 안팎이라 문체 검사에 걸린 글을 다시 쓸 여유가 생긴다 (2026-12-17).
          generationConfig: {
            temperature: 0.3,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
        signal: controller.signal,
      },
    );
    if (!response.ok) return null;

    const payload = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsed = JSON.parse(text) as { comment?: unknown };
    if (typeof parsed.comment !== "string" || !parsed.comment.trim()) return null;
    return parsed.comment;
  } catch {
    // 시간 초과·네트워크·JSON 형식 오류 모두 폴백으로 내려간다
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 세특 초안 한 건을 만든다. 던지지 않는다.
 * 자료가 없으면 빈 문구(라우트가 "자료 부족" 으로 표시), AI 가 실패하면 폴백.
 */
/**
 * 생기부 기재 요령(정본) — `docs/record-comment-guidelines.md`.
 *
 * 생성할 때마다 이 파일을 읽어 프롬프트 [기재 요령]으로 넣는다(교사가 규칙을 한곳에서 관리).
 * Vercel 번들에 포함되도록 next.config.ts 의 outputFileTracingIncludes 에 등록돼 있다.
 * 읽기 실패 시 빈 문자열 → buildCommentPrompt 가 코드 내장 기본 규칙으로 대체(생성은 멈추지 않음).
 * 배포 수명 동안 바뀌지 않으므로 한 번만 읽어 캐싱한다.
 */
let cachedGuidelines: string | null = null;
function loadGuidelines(): string {
  if (cachedGuidelines !== null) return cachedGuidelines;
  try {
    cachedGuidelines = readFileSync(join(process.cwd(), "docs/record-comment-guidelines.md"), "utf8");
  } catch {
    cachedGuidelines = "";
  }
  return cachedGuidelines;
}

export async function generateComment(
  scope: SubjectScope,
  records: StudentSessionRecord[],
  /** 정보 과목 우수 학생이면 5문장 근거 (교사 체크 또는 자동 추천) */
  excellent?: { reasons: string[] },
  /** deadline: 이 시각(ms)까지 끝내야 한다 (문체 재생성 여부를 가른다) */
  /** seed: 학번. 학생마다 대표 활동·끝맺음 순서를 갈라 주는 데만 쓰고 AI 로는 보내지 않는다 */
  /** names: 글 속에 적힌 본인·다른 학생 이름을 가리는 데만 쓴다 (AI 로는 보내지 않는다) */
  /** level: 서술 강도(상/중/하). 교사 지정 또는 자동 추정 */
  opts?: { deadline?: number; seed?: string; names?: { own?: string; others?: string[] }; level?: Level },
): Promise<{ text: string; source: "ai" | "fallback"; noData?: boolean }> {
  if (records.length === 0 || records.every((r) => !r.written)) {
    return { text: "", source: "fallback" };
  }

  const sensitive = isSensitiveSubject(scope);
  // 정보: 수행평가 제출물 4문장(+우수 1문장) (2026-12-13 교사 확정)
  // 주제선택: 4영역 x 1문장 / 진로탐색: 6단계를 4문장으로 (2026-12-15 교사 확정)
  const raw =
    scope.kind === "info"
      ? summarizeInfoPerformance(records, excellent)
      : scope.kind === "mt"
        ? summarizeMtDomains(records, { seed: opts?.seed })
        : summarizeHaiStages(records);
  // 근거가 하나도 없으면 문구를 만들지 않는다 (라우트가 '자료 부족' 으로 표시)
  if (!raw) return { text: "", source: "fallback", noData: true };
  const masked = maskNames(raw, { studentId: opts?.seed, ...opts?.names });
  const summary = opts?.level ? `${masked}\n${levelLine(opts.level)}` : masked;
  const format = scope.kind === "info" ? "info-pa" : scope.kind === "mt" ? "mt-domain" : "hai-stage";
  const max = scope.kind === "info" ? INFO_COMMENT_MAX : ELECTIVE_COMMENT_MAX;
  const prompt = buildCommentPrompt(scope.label, summary, sensitive, loadGuidelines(), format);
  // 주제선택의 작은따옴표는 활동 이름이라 그 안의 '나의'도 고치고, 정보·진로탐색은 학생 작품 이름이라 둔다
  const fixQuoted = scope.kind === "mt";
  const comment = await callGemini(prompt);
  // 진로탐색: 어려운 영어 낱말은 쉬운 말로 바꾼다 (2026-12-20 교사)
  const easy = (t: string) => (scope.kind === "hai" ? haiEasyWords(t) : t);
  const first = comment !== null ? capComment(easy(comment), max, { fixQuoted }) : "";

  if (first) {
    // 문체 검사(같은 끝맺음·같은 틀 반복, 나열식, 1인칭, '통해' 반복, 대시)에 걸리면 두 번까지 다시 쓰게 하고 걸린 것이 가장 적은 글을 쓴다.
    // 일괄 생성 한도(maxDuration)를 넘지 않게, 남은 시간이 한 번 호출분보다 적으면 다시 만들지 않는다.
    // 주제선택은 짧은 문장 기준(연결어미 하나·90자·활동 묶기 금지)으로 더 엄하게 본다
    const strict = scope.kind === "mt";
    let best = first;
    // 주제선택·진로탐색은 쉬운 말 검사도 한다 (정보는 마감이라 그대로)
    const plain = scope.kind !== "info";
    // 진로탐색: 학생이 붙인 고유한 앱 이름이 그대로 나오면 다시 쓴다 (2026-12-18 교사)
    const avoid = scope.kind === "hai" ? haiNamesToAvoid(raw) : [];
    const noPeer = scope.kind === "hai";
    // 진로탐색: 따옴표 앱 이름이 최종 앱과 다르면 다시 쓴다 (2026-12-19 교사)
    const appRef = scope.kind === "hai" ? easy(haiFinalAppRef(raw)) : "";
    const easyTerms = scope.kind === "hai";
    let issues = styleIssues(first, { strict, plain, avoid, noPeer, appRef, easyTerms });
    for (let i = 0; i < MAX_REWRITES && issues.length > 0; i += 1) {
      if (opts?.deadline !== undefined && opts.deadline - Date.now() <= TIMEOUT_MS) break;
      const retry = await callGemini(
        `${prompt}\n\n[다시 쓰기] 앞서 쓴 글: ${best}\n이 글에 문제가 있었다: ${issues.join(" / ")}. 이 점을 고쳐 다시 쓴다. 사실은 [활동 기록]에 있는 것만 쓴다.`,
      );
      const next = retry !== null ? capComment(easy(retry), max, { fixQuoted }) : "";
      if (!next) continue;
      const nextIssues = styleIssues(next, { strict, plain, avoid, noPeer, appRef, easyTerms });
      if (nextIssues.length < issues.length) {
        best = next;
        issues = nextIssues;
      }
    }
    // 진로탐색: 앱을 만든 도구 이름은 학생마다 다르게 (2026-12-20 교사)
    return { text: scope.kind === "hai" ? varyHaiToolWord(best, opts?.seed) : best, source: "ai" };
  }
  // AI 실패는 과목과 상관없이 빈 문구 → 라우트가 "오류(다시 시도)"로 알린다.
  // 예전에는 주제선택만 "수업 활동에 성실히 참여함." 을 초안으로 저장해서, 기록이 있는 학생도
  // 근거 없는 학생처럼 보였다 (2026-12-16 화1기 5명).
  return { text: "", source: "fallback" };
}

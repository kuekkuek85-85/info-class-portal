// 세특(세부특기사항) 생성기의 순수 로직: 범위 · 비식별화 · 프롬프트 · CSV.
// node:test 에서 직접 로드되므로 server-only·firebase·fetch·next 를 import 하지 않는다.
import type { ClassNo } from "./types.ts";

export type SubjectKind = "info" | "mt" | "hai";

export interface SubjectScope {
  subjectKey: string;
  label: string;
  kind: SubjectKind;
  /** 정보(info) 전용: 해당 반 */
  classNo?: ClassNo;
  /** 선택과목(mt/hai) 전용: 포함되는 분반 열쇠 (1기만) */
  groupKeys?: string[];
  /** 포함되는 마지막 차시 번호 (정보: 22차까지) */
  maxLessonNo?: number;
}

export const SUBJECT_SCOPES: SubjectScope[] = [
  ...([1, 2, 3, 4] as const).map(
    (classNo): SubjectScope => ({
      subjectKey: `info-${classNo}`,
      label: `정보 ${classNo}반`,
      kind: "info",
      classNo,
      // 22 → 35 (2026-12-11 교사 요청: 수행평가1 디지털 시민 리포트 + 수행평가2 피지컬 컴퓨팅 프로젝트(33~35차)로 쓴다)
      maxLessonNo: 35,
    }),
  ),
  // 선택과목은 분반(화/목)별로 따로 낸다 — 한 학생은 한 분반에만 있어 겹치지 않는다.
  // subjectKey 를 분반 열쇠와 똑같이 둬서 문서 ID(`회차__과목열쇠__학번`)가 분반까지 담는다.
  {
    subjectKey: "mt-tue-1",
    label: "주제선택 화 1기",
    kind: "mt",
    groupKeys: ["mt-tue-1"],
  },
  {
    subjectKey: "mt-thu-1",
    label: "주제선택 목 1기",
    kind: "mt",
    groupKeys: ["mt-thu-1"],
  },
  {
    subjectKey: "hai-tue-1",
    label: "진로탐색 화 1기",
    kind: "hai",
    groupKeys: ["hai-tue-1"],
  },
  {
    subjectKey: "hai-thu-1",
    label: "진로탐색 목 1기",
    kind: "hai",
    groupKeys: ["hai-thu-1"],
  },
];

export function getSubjectScope(subjectKey: string): SubjectScope | undefined {
  return SUBJECT_SCOPES.find((s) => s.subjectKey === subjectKey);
}

/** 세션이 이 과목의 세특 범위에 들어가는지. 리허설은 항상 제외. */
export function sessionInScope(
  session: { classNo: number; groupKey?: string; lessonNo: number; rehearsal?: boolean },
  scope: SubjectScope,
): boolean {
  if (session.rehearsal) return false;
  if (scope.kind === "info") {
    return (
      !session.groupKey &&
      session.classNo === scope.classNo &&
      session.lessonNo <= (scope.maxLessonNo ?? 22)
    );
  }
  return !!session.groupKey && (scope.groupKeys ?? []).includes(session.groupKey);
}

/** 마음톡톡은 감정 글이 있어 학생 글을 AI 로 보내지 않는다. */
export function isSensitiveSubject(scope: SubjectScope): boolean {
  return scope.kind === "mt";
}

export interface StudentSessionRecord {
  lessonNo: number;
  title: string;
  /** 이 차시의 활동 통 (정보 수행평가 근거를 고를 때 쓴다) */
  activityId?: string;
  activityLabels: string[];
  written: boolean;
  reflectionAnswers: string[];
  /** key 는 정보 수행평가 근거를 고를 때 쓴다 (프롬프트에는 label·value 만 나간다) */
  worksheetAnswers: { key?: string; label: string; value: string }[];
}

/**
 * 정보 과목 생기부 = 수행평가 두 개를 2문장씩, 모두 4문장 (2026-12-11 교사 확정).
 * 각 수행평가의 근거는 학생 작품(artifact)의 아래 칸들이다. 활동 통(activityId) + 칸(key) 으로 고른다.
 */
export const INFO_PERFORMANCE = [
  {
    name: "수행평가1 디지털 시민 리포트",
    /** 이 차시 범위에 쓴 기록이 있으면 '참여는 함' 으로 본다 (제출물이 없을 때 대체 근거) */
    lessons: [6, 11] as const,
    sources: [
      // 리포트 ① 진로 기사 (6~8차, career-plan)
      { activityId: "career-plan", keys: ["news_title", "news_scene", "news_change", "news_real", "news_interview", "news_caption"] },
      // 리포트 ② 디지털 윤리 사례 (11차, digital-ethics)
      { activityId: "digital-ethics", keys: ["de11_case", "de11_cause", "de11_cope", "de11_prevent_self", "de11_prevent_group", "de11_reflect"] },
    ],
  },
  {
    name: "수행평가2 피지컬 컴퓨팅 프로젝트",
    lessons: [33, 35] as const,
    sources: [
      // 마이크로비트 자기 프로젝트 (33~35차, microbit-makecode)
      {
        activityId: "microbit-makecode",
        keys: [
          "mb33_who", "mb33_when", "mb33_what", "mb33_state_now", "mb33_state_goal",
          "mb33_in", "mb33_out", "mb33_func", "mb33_algo",
          "mb34_impl", "mb34_missed", "mb35_test_ok", "mb35_test_fix",
        ],
      },
    ],
  },
] as const;

/** 제출물이 없고 그 단원 참여 기록도 없을 때 문구에 남기는 표시 - 교사가 보고 고친다 */
export const MISSING_MARK = (name: string) => `[확인 필요: ${name} 제출물 없음]`;

/**
 * 정보 과목 요약: 수행평가 두 덩어리로 나눠 그 학생의 제출물만 싣는다.
 * 같은 활동 통을 여러 차시가 써서 같은 칸이 여러 번 나오므로 칸마다 한 번만 싣는다.
 * 제출물이 없으면 '없음' 과 그 단원 참여 여부만 적는다 (AI 가 내용을 지어내지 않게).
 */
export function summarizeInfoPerformance(records: StudentSessionRecord[]): string {
  const lines: string[] = [];
  for (const pa of INFO_PERFORMANCE) {
    lines.push(`[${pa.name}]`);
    const seen = new Set<string>();
    for (const source of pa.sources) {
      const allowed = new Set<string>(source.keys);
      for (const r of records) {
        if (r.activityId !== source.activityId) continue;
        for (const w of r.worksheetAnswers) {
          if (!w.key || !allowed.has(w.key) || seen.has(w.key) || !w.value.trim()) continue;
          seen.add(w.key);
          lines.push(`  ${w.label}: ${clip(w.value)}`);
        }
      }
    }
    if (seen.size === 0) {
      const [from, to] = pa.lessons;
      const joined = records.some((r) => r.written && r.lessonNo >= from && r.lessonNo <= to);
      lines.push(
        joined
          ? "  제출물 없음 (이 단원 수업 활동에는 참여함)"
          : `  제출물 없음 (이 단원 참여 기록도 없음) - 표시: ${MISSING_MARK(pa.name)}`,
      );
    }
  }
  return fixActivityNames(lines.join("\n"));
}

/** 정보 과목 4문장 형식 지시 - [기재 요령]의 분량(약 2문장·200자)보다 앞선다 */
const INFO_FORMAT_RULE = [
  "[정보 과목 형식] 이 형식이 [기재 요령]의 분량 규칙보다 앞선다.",
  "- 모두 4문장. 1·2문장은 수행평가1 디지털 시민 리포트, 3·4문장은 수행평가2 피지컬 컴퓨팅 프로젝트를 쓴다.",
  "- 각 문장은 '~함'으로 끝내고, 줄바꿈 없이 띄어쓰기 한 칸으로 이어 쓴다. 공백 포함 350자 안팎.",
  "- 학생 제출물에 있는 주제·내용·만든 것·기능·과정만 근거로 쓴다. 없는 내용은 지어내지 않는다.",
  "- '제출물 없음 (이 단원 수업 활동에는 참여함)'이면 그 2문장은 내용 없이 수업 참여 사실만 쓴다.",
  "- '제출물 없음 (이 단원 참여 기록도 없음)'이면 그 2문장 대신 요약에 적힌 '[확인 필요: ...]' 표시를 그대로 한 번만 쓴다.",
].join("\n");

/** 정보 과목 문구 글자 수 상한 (4문장). NEIS 세특 1500바이트(한글 약 500자) 안에 넉넉히 든다 */
export const INFO_COMMENT_MAX = 400;

/** 프롬프트에 넣는 학생 글 한 덩어리의 길이 상한 */
const MAX_TEXT = 300;

function clip(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT)}…` : t;
}

/**
 * 학생 한 명의 세션 기록을 프롬프트용 요약 문자열로.
 * sensitive=true 이면 제목·활동 이름·작성 여부·참여 횟수만 쓰고,
 * 학생이 쓴 글(reflectionAnswers, worksheetAnswers.value)은 읽지 않는다.
 */
/**
 * 생기부에 쓰는 활동 이름을 교사가 정한 꼴로 맞춘다 (2026-12-11 교사 요청).
 * 「피하기 게임」은 「똥 피하기 게임」으로. 이미 '똥'이 붙은 것은 그대로 둬서 '똥 똥'이 되지 않게 한다.
 */
export function fixActivityNames(text: string): string {
  return (
    text
      .replace(/(똥\s*)?피하기\s*게임/g, (match, ddong) => (ddong ? match : "똥 피하기 게임"))
      // 마이크로비트(제품명)·옛 일반 명칭 「소형 코딩 보드」는 「피지컬 컴퓨팅 보드」로 (2026-12-12 교사 요청).
      // 괄호 덧말 「(피지컬 컴퓨팅 도구)」까지 함께 먹어 「피지컬 컴퓨팅 보드(피지컬 컴퓨팅 도구)」처럼 겹치지 않게 한다
      .replace(/(?:소형\s*코딩\s*보드|마이크로\s*비트)(?:\s*\(\s*피지컬\s*컴퓨팅\s*(?:도구|보드)\s*\))?/g, "피지컬 컴퓨팅 보드")
  );
}

export function summarizeForPrompt(records: StudentSessionRecord[], sensitive: boolean): string {
  const lines: string[] = [`참여 ${records.length}회`];
  for (const r of records) {
    const activities = r.activityLabels.length > 0 ? ` / 활동: ${r.activityLabels.join(", ")}` : "";
    lines.push(`- ${r.lessonNo}차 ${r.title}${activities} / ${r.written ? "작성함" : "미작성"}`);
    if (sensitive) continue;
    for (const a of r.reflectionAnswers) {
      if (a.trim()) lines.push(`  성찰: ${clip(a)}`);
    }
    for (const w of r.worksheetAnswers) {
      if (w.value.trim()) lines.push(`  ${w.label}: ${clip(w.value)}`);
    }
  }
  return fixActivityNames(lines.join("\n"));
}

/**
 * 생성 시 지키는 [기재 요령] — 정본은 `docs/record-comment-guidelines.md` 다(서버가 읽어 `guidelines` 로 넘김).
 * 아래 내장 규칙은 그 파일을 못 읽었을 때의 안전망(동일 취지)이다. 한쪽을 고치면 다른 쪽도 맞춘다.
 */
const FALLBACK_RULES = [
  "- 교사가 학생을 관찰한 사실을 중심으로 쓴다.",
  "- 문장은 현재형 종결어미 '~함'으로 끝낸다. (예: 발표함, 정리함)",
  "- 약 2문장으로 쓴다. 줄바꿈 없이, 문장과 문장 사이는 띄어쓰기 한 칸으로 이어 쓴다.",
  "- 활동을 전부 나열하지 말고 대표 활동 위주로 쓴다.",
  "- 특정 회사·제품·브랜드·서비스·앱 이름을 쓰지 말고 일반 명칭으로 바꿔 쓴다. (예: 파이썬 → 텍스트 프로그래밍 언어, 특정 디자인 앱 → 디자인 도구)",
  "- 중학생이 이해할 수 있는 쉬운 말을 쓴다. 어려운 한자어·고난도 어휘는 피하고 쉬운 말로 바꾼다. (예: 다중 객체 → 여러 대상)",
  "- 학교에서 흔히 쓰는 영어 외래어는 우리말로 바꾸지 않고 그대로 쓴다. (예: 리스트, 코드, 프로그램, 디버깅, 프롬프트, 알고리즘, 게임, 블록 / 목록 → 리스트)",
  "- 번역투를 쓰지 않는다. 명사를 잇거나 목적어를 겹치지 말고 동사를 살려 자연스러운 우리말로 쓴다.",
  "  (나쁜 예: 게임 제작을 계획함 → 좋은 예: 만들 게임을 기획함 / 나쁜 예: 피드백을 통해 코드 개선을 진행함 → 좋은 예: 친구 피드백을 받아 코드를 고침)",
].join("\n");

/**
 * 기재 요령 파일(MD)이 옛 내용이어도 늘 지키게 코드로 덧붙이는 문체 가드 (2026-12-11 교사 요청).
 * 번역투 금지 + 흔한 영어 외래어 그대로 쓰기.
 */
const STYLE_RULE =
  "[문체] 번역투('~ 제작을 계획함', '~에 대한 ~을 수행함', '~를 통해 ~을 진행함', '~하는 것을') 대신 동사를 살린 자연스러운 우리말로 쓴다. " +
  "리스트·코드·프로그램·디버깅·프롬프트·알고리즘·게임·블록 같은 흔한 영어 외래어는 우리말로 바꾸지 않는다. " +
  "피하기 게임 활동은 늘 '똥 피하기 게임'으로 쓴다. 마이크로비트는 '피지컬 컴퓨팅 보드'로 쓴다.";

/** 마음 톡톡 등 민감 과목 프롬프트에 늘 덧붙이는 가드 — 기재 요령 파일 편집과 무관하게 코드로 보장. */
const SENSITIVE_RULE = "학생의 감정·속마음은 쓰지 말고 활동 사실만 쓴다.";

/**
 * guidelines 가 주어지면(= docs/record-comment-guidelines.md 본문) 그것을 [기재 요령]으로 쓰고,
 * 없으면 FALLBACK_RULES 를 쓴다. sensitive 면 가드 한 줄을 늘 덧붙인다.
 */
export function buildCommentPrompt(
  subjectLabel: string,
  summary: string,
  sensitive: boolean,
  guidelines?: string,
  /** "info-pa" 면 정보 과목 수행평가 4문장 형식을 덧붙인다 */
  format?: "info-pa",
): string {
  const rulesBlock = guidelines && guidelines.trim() ? guidelines.trim() : FALLBACK_RULES;
  return [
    `다음은 ${subjectLabel} 수업에서 한 학생의 활동 기록이다.`,
    "아래 [기재 요령]을 반드시 지켜, 학교생활기록부 세부능력 및 특기사항 문구를 작성해라.",
    "",
    "[기재 요령]",
    rulesBlock,
    "",
    STYLE_RULE,
    ...(format === "info-pa" ? ["", INFO_FORMAT_RULE] : []),
    ...(sensitive ? ["", `[주의] ${SENSITIVE_RULE}`] : []),
    "",
    "[활동 기록]",
    summary,
    "",
    'JSON만 출력: {"comment":"..."}',
  ].join("\n");
}

/** 줄바꿈·연속 공백을 한 칸으로 모으고, 상한(기본 200자)을 넘으면 마지막 '함'/문장부호 경계에서 자른다. */
export function capComment(text: string, max = 200): string {
  // 생기부 문구는 줄바꿈 없이 문장 사이를 띄어쓰기 한 칸으로 잇는다.
  const t = fixActivityNames(text.replace(/\s+/g, " ").trim());
  if (t.length <= max) return t;
  const head = t.slice(0, max);
  const cut = Math.max(head.lastIndexOf("함"), head.lastIndexOf("."), head.lastIndexOf("!"), head.lastIndexOf("?"), head.lastIndexOf("。"));
  // 경계가 너무 앞이면(절반 미만) 의미가 크게 사라지므로 그냥 상한에서 자른다.
  return cut >= max / 2 ? head.slice(0, cut + 1) : head;
}

// --- CSV (api/teacher/export 의 csvCell/BOM 방식을 의도적으로 복제: 그 파일은 server 전용) ---

const BOM = "﻿";

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function recordCommentsCsv(
  rows: { subject: string; group: string; studentId: string; name: string; text: string }[],
): string {
  const lines = [["과목", "반/분반", "학번", "이름", "세특"].map(csvCell).join(",")];
  for (const r of rows) {
    lines.push([r.subject, r.group, r.studentId, r.name, r.text].map(csvCell).join(","));
  }
  return BOM + lines.join("\r\n");
}

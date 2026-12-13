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
  /**
   * 바이브 코딩 기록 (정보 수행평가2 코드 근거). 코드 원문은 AI 로 보내지 않고
   * analyzeMakecode 로 뽑은 센서·출력 이름과 다듬은 횟수만 쓴다.
   */
  vibe?: { key: string; code: string; tries: number; mine: boolean }[];
}

/**
 * 정보 과목 생기부 = 다섯 덩어리 (2026-12-13 교사 확정).
 *  1문장 수행평가1 진로직업 기사 / 2문장 수행평가1 디지털 윤리 /
 *  3문장 수행평가2 고른 문제·주제 / 4문장 수행평가2 센서·출력과 해결 방식 /
 *  5문장 우수 학생만 (반마다 10명 안팎).
 * 근거는 학생 작품(artifact)의 아래 칸들이다. 활동 통(activityId) + 칸(key) 으로 고른다.
 */
export const INFO_PARTS = [
  {
    no: 1,
    name: "수행평가1 디지털 시민 리포트 - 진로직업 기사",
    lessons: [5, 8] as const,
    activityId: "career-plan",
    keys: ["job", "news_title", "news_scene", "news_change", "news_real", "news_interview", "news_caption"],
  },
  {
    no: 2,
    name: "수행평가1 디지털 시민 리포트 - 디지털 윤리",
    lessons: [9, 11] as const,
    activityId: "digital-ethics",
    keys: ["de11_case", "de11_cause", "de11_cope", "de11_prevent_self", "de11_prevent_group", "de11_grill_ans"],
  },
  {
    no: 3,
    name: "수행평가2 피지컬 컴퓨팅 프로젝트 - 고른 문제와 주제",
    lessons: [33, 35] as const,
    activityId: "microbit-makecode",
    keys: ["mb33_who", "mb33_when", "mb33_what", "mb33_state_now", "mb33_state_goal"],
  },
  {
    no: 4,
    name: "수행평가2 피지컬 컴퓨팅 프로젝트 - 센서·출력과 해결 방식",
    lessons: [33, 35] as const,
    activityId: "microbit-makecode",
    keys: ["mb33_in", "mb33_out", "mb33_func", "mb33_algo", "mb34_impl", "mb34_missed", "mb35_test_ok", "mb35_test_fix"],
    /** 이 칸의 바이브 코딩 마지막 코드에서 센서·출력을 뽑는다 */
    codeKey: "mb34_vibe",
  },
] as const;

/** 제출물이 없고 그 단원 참여 기록도 없을 때 문구에 남기는 표시 - 교사가 보고 고친다 */
export const MISSING_MARK = (name: string) => `[확인 필요: ${name} 제출물 없음]`;

/** MakeCode 파이썬에서 찾는 입력(센서)·출력(액추에이터). 이름은 생기부에 쓸 일반 명칭 */
const SENSOR_PATTERNS: [RegExp, string][] = [
  [/input\.(on_gesture|acceleration|rotation|is_gesture)/, "가속도 센서(기울기·흔들기)"],
  [/input\.(on_button_pressed|button_is_pressed)/, "버튼"],
  [/input\.temperature/, "온도 센서"],
  [/input\.light_level/, "빛 센서"],
  [/input\.(sound_level|on_sound)/, "소리 센서"],
  [/input\.(compass_heading|magnetic_force)/, "나침반 센서"],
  [/input\.(on_logo_event|logo_is_pressed)/, "터치 로고"],
  [/input\.(on_pin_pressed|pin_is_pressed)|pins\.(digital_read_pin|analog_read_pin)/, "핀 입력(외부 센서)"],
  [/radio\.on_received/, "무선 수신"],
];
const ACTUATOR_PATTERNS: [RegExp, string][] = [
  [/basic\.(show_|plot)|led\.(plot|toggle|unplot|plot_bar_graph)|game\.create_sprite/, "LED 화면"],
  [/music\.|soundExpression|music_play/, "스피커(소리)"],
  [/pins\.servo_write_pin/, "서보 모터"],
  [/pins\.(digital_write_pin|analog_write_pin)/, "핀 출력(외부 장치)"],
  [/radio\.send_/, "무선 송신"],
];

/** 바이브 코딩으로 받은 MakeCode 코드에서 쓴 센서·출력·구조를 뽑는다 (코드 원문은 밖으로 안 나간다) */
export function analyzeMakecode(code: string): { sensors: string[]; actuators: string[]; ifs: number; loops: number } {
  const pick = (patterns: [RegExp, string][]) => patterns.filter(([re]) => re.test(code)).map(([, name]) => name);
  return {
    sensors: pick(SENSOR_PATTERNS),
    actuators: pick(ACTUATOR_PATTERNS),
    ifs: (code.match(/^\s*(if|elif)\b/gm) ?? []).length,
    loops: (code.match(/basic\.forever|^\s*(while|for)\b/gm) ?? []).length,
  };
}

/** 칸마다 한 번만, 가장 먼저 나온 값으로 (같은 활동 통을 여러 차시가 쓴다) */
function answersFor(records: StudentSessionRecord[], activityId: string, keys: readonly string[]) {
  const allowed = new Set<string>(keys);
  const seen = new Map<string, { label: string; value: string }>();
  for (const r of records) {
    if (r.activityId !== activityId) continue;
    for (const w of r.worksheetAnswers) {
      if (!w.key || !allowed.has(w.key) || seen.has(w.key) || !w.value.trim()) continue;
      seen.set(w.key, { label: w.label, value: w.value });
    }
  }
  return seen;
}

function vibeFor(records: StudentSessionRecord[], key: string) {
  for (const r of records) {
    const hit = r.vibe?.find((v) => v.key === key && v.code.trim());
    if (hit) return hit;
  }
  return undefined;
}

/**
 * 우수 판정 점수 (0~100) - 제출물로만 매긴다. 교사가 패널에서 켜고 끌 수 있다.
 *  · 빠짐없이 냄 (40): 네 덩어리 칸을 채운 비율
 *  · 자세히 씀 (30): 네 덩어리 글 분량 (1600자면 만점)
 *  · AI 답을 검토하고 다듬음 (30): AI 질문에 자기 말로 답함(de11_grill_ans), AI가 빠뜨린 점을 짚음(mb34_missed),
 *    실물 시험 뒤 고침(mb35_test_fix), 바이브 코딩을 3번 넘게 다듬거나 내 코드를 붙여 고침
 */
export function scoreExcellence(records: StudentSessionRecord[]): { score: number; reasons: string[] } {
  let filled = 0;
  let total = 0;
  let chars = 0;
  const all = new Map<string, string>();
  for (const part of INFO_PARTS) {
    const got = answersFor(records, part.activityId, part.keys);
    total += part.keys.length;
    filled += got.size;
    for (const [k, v] of got) {
      chars += Math.min(v.value.trim().length, 400);
      all.set(k, v.value.trim());
    }
  }
  const reasons: string[] = [];
  const complete = total ? filled / total : 0;
  const volume = Math.min(chars / 1600, 1);
  if (complete >= 0.85) reasons.push("수행평가 칸을 빠짐없이 성실하게 채움");
  if (volume >= 0.8) reasons.push("내용을 구체적이고 자세하게 씀");
  let ai = 0;
  if ((all.get("de11_grill_ans") ?? "").length >= 40) {
    ai += 10;
    reasons.push("AI의 질문에 자기 생각으로 답하며 주장을 다듬음");
  }
  if ((all.get("mb34_missed") ?? "").length >= 30) {
    ai += 8;
    reasons.push("AI가 만든 코드에서 빠진 점을 스스로 찾아냄");
  }
  if ((all.get("mb35_test_fix") ?? "").length >= 30) {
    ai += 6;
    reasons.push("실물로 시험해 보고 고칠 점을 찾아 고침");
  }
  const vibe = vibeFor(records, "mb34_vibe");
  if (vibe && (vibe.tries >= 3 || vibe.mine)) {
    ai += 6;
    reasons.push("AI 코드를 그대로 쓰지 않고 여러 번 고쳐 다듬음");
  }
  const score = Math.round(complete * 40 + volume * 30 + ai);
  return { score, reasons };
}

/** 반 안에서 우수 후보를 고른다: 점수 EXCELLENT_MIN 이상 중 위에서 EXCELLENT_MAX 명까지 */
export const EXCELLENT_MIN = 75;
export const EXCELLENT_MAX = 10;
export function pickExcellent(scores: Map<string, number>, max = EXCELLENT_MAX, min = EXCELLENT_MIN): Set<string> {
  return new Set(
    [...scores]
      .filter(([, s]) => s >= min)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, max)
      .map(([id]) => id),
  );
}

/**
 * 정보 과목 요약: 네 덩어리로 나눠 그 학생의 제출물만 싣는다(+ 우수면 우수 근거).
 * 제출물이 없으면 '없음' 과 그 단원 참여 여부만 적는다 (AI 가 내용을 지어내지 않게).
 */
export function summarizeInfoPerformance(
  records: StudentSessionRecord[],
  excellent?: { reasons: string[] },
): string {
  const lines: string[] = [];
  for (const part of INFO_PARTS) {
    lines.push(`[${part.no}문장 근거: ${part.name}]`);
    const got = answersFor(records, part.activityId, part.keys);
    for (const { label, value } of got.values()) lines.push(`  ${label}: ${clip(value)}`);
    let code = false;
    if ("codeKey" in part) {
      const vibe = vibeFor(records, part.codeKey);
      if (vibe) {
        const a = analyzeMakecode(vibe.code);
        code = a.sensors.length + a.actuators.length > 0;
        lines.push(
          `  제출 코드 분석: 입력 ${a.sensors.join(", ") || "없음"} / 출력 ${a.actuators.join(", ") || "없음"}` +
            ` / 조건문 ${a.ifs}개, 반복 ${a.loops}개 / AI에게 고쳐 달라고 한 횟수 ${vibe.tries}번${vibe.mine ? ", 자기 코드를 붙여 고침" : ""}`,
        );
      }
    }
    if (got.size === 0 && !code) {
      const [from, to] = part.lessons;
      const joined = records.some((r) => r.written && r.lessonNo >= from && r.lessonNo <= to);
      lines.push(
        joined
          ? "  제출물 없음 (이 단원 수업 활동에는 참여함)"
          : `  제출물 없음 (이 단원 참여 기록도 없음) - 표시: ${MISSING_MARK(part.name.split(" - ")[0])}`,
      );
    }
  }
  if (excellent) {
    lines.push("[5문장 근거: 우수 학생]");
    for (const reason of excellent.reasons) lines.push(`  ${reason}`);
  }
  return fixActivityNames(lines.join("\n"));
}

/** 정보 과목 형식 지시 - [기재 요령]의 분량(약 2문장·200자)보다 앞선다 */
const INFO_FORMAT_RULE = [
  "[정보 과목 형식] 이 형식이 [기재 요령]의 분량 규칙보다 앞선다.",
  "- [활동 기록]의 'N문장 근거' 덩어리 하나로 한 문장씩, 순서대로 쓴다. '5문장 근거'가 없으면 4문장만 쓴다.",
  "- 1문장: 학생이 고른 진로직업 이름과 기사에서 다룬 변화를 넣는다. 2문장: 학생이 직접 쓴 윤리 사례·원인·예방 주장을 넣는다.",
  "- 3문장: 학생이 고른 문제(누가·언제·무엇이 불편한지)와 프로젝트 주제를 넣는다.",
  "- 4문장: 제출 코드 분석의 센서·출력 이름과, 그것으로 문제를 어떻게 해결하는 프로그램을 짰는지 넣는다.",
  "- 5문장(있을 때만): 우수 근거를 바탕으로 학생의 성실함·창의성·AI 결과를 검토해 다듬는 태도를 한 문장으로 쓴다.",
  "- 학생마다 다른 고유 내용(직업명, 주장, 문제, 센서 이름)을 꼭 넣고, 누구에게나 붙는 틀에 박힌 문장은 쓰지 않는다.",
  "- 각 문장은 '~함'으로 끝내고, 줄바꿈 없이 띄어쓰기 한 칸으로 이어 쓴다. 4문장이면 350자, 5문장이면 420자 안팎.",
  "- 학생 제출물에 있는 내용만 근거로 쓴다. 없는 내용은 지어내지 않는다.",
  "- '제출물 없음 (이 단원 수업 활동에는 참여함)'이면 그 문장은 내용 없이 수업 참여 사실만 쓴다.",
  "- '제출물 없음 (이 단원 참여 기록도 없음)'이면 그 문장 대신 요약에 적힌 '[확인 필요: ...]' 표시를 그대로 쓴다(같은 표시는 한 번만).",
].join("\n");

/** 정보 과목 문구 글자 수 상한 (5문장까지). 450자 x 3바이트 = 1350바이트로 NEIS 세특 1500바이트 안에 든다 */
export const INFO_COMMENT_MAX = 450;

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

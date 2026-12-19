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
  // 2기 (2026-12-15 교사 요청). 명단은 분반 수강 명단(enrollments) 그대로라 1기와 겹치지 않는다.
  {
    subjectKey: "mt-tue-2",
    label: "주제선택 화 2기",
    kind: "mt",
    groupKeys: ["mt-tue-2"],
  },
  {
    subjectKey: "mt-thu-2",
    label: "주제선택 목 2기",
    kind: "mt",
    groupKeys: ["mt-thu-2"],
  },
  {
    subjectKey: "hai-tue-2",
    label: "진로탐색 화 2기",
    kind: "hai",
    groupKeys: ["hai-tue-2"],
  },
  {
    subjectKey: "hai-thu-2",
    label: "진로탐색 목 2기",
    kind: "hai",
    groupKeys: ["hai-thu-2"],
  },
];

/** 교사 임시 좌석(x30)·테스트 좌석(90번 이상)은 생기부 명단에서 뺀다 */
export function isTeacherOrTestSeat(studentId: string): boolean {
  const seat = Number(studentId.slice(-2));
  return !/^\d{5}$/.test(studentId) || seat === 30 || seat >= 90;
}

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
  /**
   * 선택과목(주제선택·진로탐색) 근거: 이 차시 활동지에서 채운 칸(종류 무관)과 글 길이.
   * 값은 들고 있지 않다 - 참여 여부·산출물 종류·분량만 판단한다.
   */
  filled?: { key: string; kind: string; len: number }[];
  /**
   * 주제선택 전용: AI 로 보내도 되는 '의견형' 칸의 값만 (MT_SHAREABLE_KEYS).
   * 감정 글·마음일기는 여기 들어오지 않는다.
   */
  shared?: { key: string; value: string }[];
  /** 진로탐색 전용: 친구 앱을 평가한 수 (pe_학번 칸 수) */
  peerReviews?: number;
  /** 진로탐색 전용: 이 차시 발표자 명단에 들었는가 */
  presented?: boolean;
  /** 진로탐색 전용: 친구들에게 받은 앱 평가 수 (다른 학생 활동지의 pe_내학번 칸 수) */
  peerReceived?: number;
}

// ------------------------------------------------------------ 주제선택(마음 톡톡) 4영역

/**
 * 주제선택 생기부 = 4영역 x 1문장 (2026-12-15 교사 확정, 1기·2기 공통).
 * 활동(칸 묶음)을 영역에 매핑한다. 회기 계획(seed-mt*.ts)의 영역 구분을 따르되,
 * 교사 원칙에 맞춰 회복탄력성(4회기 실패 노래)·자가진단은 마음건강으로 둔다.
 * 근거로 쓰는 것은 '그 활동에 참여했는가 + 산출물 종류·분량' 뿐이고, 학생 글은
 * MT_SHAREABLE_KEYS(감정이 아닌 의견형 답)만 짧게 싣는다.
 * 이름은 교사가 쓰는 글에 그대로 들어가므로 '나의·내·나를' 대신 관찰자 시점으로 적는다
 * (2026-12-17 교사 요청). '나 전달법'은 정식 용어라 그대로 둔다.
 */
/**
 * 활동마다 name(내부 이름, 머리말 검사에 쓴다)과 say(프롬프트에 싣는 풀어 쓴 표현)를 둔다.
 * 2026-12-18 교사: '관계 덕목 캘리그래피'처럼 명사만 붙인 압축 이름은 문장에 그대로 쓰지 말고 풀어 쓴다.
 */
export const MT_DOMAINS: {
  name: string;
  competency: string;
  activities: { name: string; say?: string; keys: string[] }[];
}[] = [
  {
    name: "자기",
    competency: "자기 감정을 알아차리고 표현하는 힘, 자기 이해",
    activities: [
      { name: "감정 낱말 퀴즈", say: "감정을 나타내는 낱말의 뜻을 맞히는 퀴즈 풀기", keys: ["word_quiz"] },
      { name: "감정 낱말로 경험 적어 보기", say: "감정을 나타내는 낱말을 골라 겪은 일 적어 보기", keys: ["word1", "word2", "word3", "share_feel", "share_line"] },
      { name: "애니메이션 속 감정 캐릭터 살펴보기", keys: ["io_me", "io_why", "io_line", "io_grow", "io_anxiety"] },
      { name: "영화·예능 장면에서 마음 찾아보기", keys: ["scene_what", "scene_why", "scene_help", "scene_link", "scene_photo"] },
      { name: "AI의 감정 추측과 실제 마음 비교하기", say: "AI가 추측한 감정과 실제 마음 비교하기", keys: ["draft", "lens", "verdict", "compare_hit", "compare_why"] },
      { name: "디자인 도구로 감정 캐릭터 만들기", keys: ["canva_prompt", "canva_url"] },
      // 감정 지도와 조절 전략은 서로 다른 활동이다 (2026-12-16 교사: 한 덩어리로 묶이면 억지스럽다)
      { name: "학교 감정 지도 그리기", say: "학교 곳곳에서 드는 감정을 지도에 표시하기", keys: ["map_most", "map_marks", "map_hard"] },
      { name: "상황별 감정 조절 전략 세우기", say: "상황에 따라 감정을 다스리는 방법 세우기", keys: ["map_strategy", "map_mine"] },
      { name: "마음을 회복시키는 색·공간·물건 정하기", keys: ["heal_color", "heal_place", "heal_thing", "plan_when", "plan_how"] },
      { name: "자신의 강점 찾아보기", keys: ["strength_kw", "strength_line"] },
    ],
  },
  {
    name: "대인관계",
    competency: "의사소통 능력, 다른 관점을 이해하고 공감하는 힘",
    activities: [
      { name: "같은 그림을 다르게 보는 관점 차이 살피기", keys: ["persp_reflect"] },
      { name: "문화마다 다른 감정 표현 찾아보기", keys: ["culture_pick", "wrap_apply"] },
      { name: "표정을 읽는 AI 모델 만들기", keys: ["a2_tm_model_url", "a2_tm_reflect"] },
      { name: "나 전달법으로 바꿔 말하기", keys: ["a4_imsg", "a4_imsg_fb"] },
      {
        name: "갈등 상황에서 양쪽 입장과 바람 나눠 보기",
        keys: ["a4_conflict_situation", "a4_conflict_side", "a4_conflict_stance", "a4_conflict_feeling", "a4_conflict_want", "a4_conflict_fb", "a4_conflict_analysis"],
      },
      { name: "관계 덕목 캘리그래피 만들기", say: "관계에서 소중한 덕목 하나를 골라 캘리그래피로 표현하기", keys: ["a4_virtue", "a4_calli_image", "a4_calli_url"] },
      { name: "공감 문장 만들기와 감정 대화 잇기", say: "공감하는 말을 지어 보고 감정을 나누는 대화 이어 쓰기", keys: ["a5_empathy", "a5_empathy_fb", "a5_bubble", "a5_dialogue", "a5_comic_prompt"] },
      { name: "위로 챗봇 설계하고 대화하기", say: "위로해 주는 챗봇을 설계하고 대화해 보기", keys: ["cb_situation", "cb_persona", "cb_tone", "cb_ask", "cb_help", "cb_chat"] },
    ],
  },
  {
    name: "공동체",
    competency: "협력하는 태도, 함께 정한 규칙을 존중하는 공동체 의식",
    activities: [
      { name: "그림 맞히기 게임", say: "친구가 그린 그림을 보고 낱말을 맞히는 게임", keys: ["sk_word", "sk_feel", "sk_perspective", "sk_fun"] },
      { name: "말 없이 이어 그리는 릴레이 그림", say: "말 없이 한 장의 그림을 차례로 이어 그리기", keys: ["relay", "relay_reflect"] },
      { name: "협력과 배신을 고르는 딜레마 게임", keys: ["pd_game", "pd_reflect"] },
      { name: "숫자 줄기 잇기 게임(STREAMS)", say: "숫자를 칸에 놓아 길게 이어지는 줄을 만드는 게임", keys: ["st_game", "st_strategy", "st_feel"] },
      { name: "우리 학교 상점·벌점 규칙 만들기", say: "학교 상점과 벌점 기준을 직접 정해 보기", keys: ["rule_ideas", "rule_feedback", "rule_result"] },
      { name: "밸런스 게임", say: "두 가지 중 하나를 고르고 까닭을 나누는 게임", keys: ["bal_poll"] },
      { name: "모두가 이기는 방법을 찾는 윈윈 게임", say: "모두가 이기는 방법을 찾는 게임", keys: ["ww_poll", "ww_reflect"] },
      { name: "집단지성 퀴즈", say: "친구들과 생각을 모아 퀴즈 풀기", keys: ["cq_poll"] },
    ],
  },
  {
    name: "마음건강",
    competency: "실패에서 다시 일어서는 회복탄력성, 스스로 마음을 살피고 도움을 청하는 힘",
    activities: [
      {
        name: "실패 경험을 배움으로 바꿔 노래로 만들기",
        keys: ["fail_pick", "fail_comic", "reframe", "learn_line", "brag_title", "lyric_line", "suno_prompt", "song_url", "build_url", "stars"],
      },
      { name: "다시 일어서는 모습을 한 문장으로 정리하기", keys: ["closing_line"] },
      { name: "자신의 뇌구조 그려 보기", say: "머릿속을 차지한 생각을 그림으로 나누어 그려 보기", keys: ["brain_emotions"] },
      { name: "바라는 행복과 가치 돌아보기", keys: ["happy_values", "happy_life", "happy_efforts", "happy_cheer"] },
      { name: "마음 건강·스마트폰과 AI 과의존 자가진단", say: "스마트폰과 AI를 얼마나 기대어 쓰는지 스스로 점검하기", keys: ["selftest_feel"] },
      { name: "인생 그래프 그리기", say: "지금까지 겪은 일의 오르내림을 선으로 그려 보기", keys: ["lifegraph_crisis"] },
      { name: "마음 건강을 지키는 실천 방법 세우기", keys: ["mh_practice"] },
      { name: "도움 요청할 곳 찾고 요청하는 말 연습하기", keys: ["mh_help_research", "mh_help_msg"] },
      { name: "수업 활동 돌아보기", keys: ["portfolio"] },
    ],
  },
];

/**
 * 주제선택에서 AI 로 보내도 되는 칸 (감정이 아닌 의견형 답). 그 밖의 학생 글은 보내지 않는다.
 * 강점 키워드, 문화 예시, 존중 실천, 관계 덕목, 규칙 아이디어, 규칙의 필요, 게임 전략, 윈윈 방법.
 */
export const MT_SHAREABLE_KEYS: ReadonlySet<string> = new Set([
  "strength_kw",
  "culture_pick",
  "wrap_apply",
  "a4_virtue",
  "rule_ideas",
  "pd_reflect",
  "st_strategy",
  "ww_reflect",
]);
/** 의견형 답도 짧게만 싣는다 */
const MT_SHARE_MAX = 60;

/**
 * AI 로 보내기 전에 요약 속 학번과 이름을 가린다 (2026-12-17).
 * 정보 수행평가 기사는 학생이 자기 이름을 주인공으로 쓰게 되어 있어, 글 속에 이름이 그대로 들어 있었다.
 * 본인 이름은 '학생', 다른 학생 이름은 '친구'로 바꾼다. 두 글자 이름은 흔한 낱말과 겹칠 수 있어
 * 본인 것만, 낱말 첫머리에 나올 때 바꾼다.
 */
export function maskNames(text: string, who: { studentId?: string; own?: string; others?: string[] }): string {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let out = text;
  if (who.studentId) out = out.replace(new RegExp(`(?<!\\d)${esc(who.studentId)}(?!\\d)`, "g"), "학생");
  const own = who.own?.trim() ?? "";
  if (own.length >= 3) {
    out = out.replaceAll(own, "학생");
    // 성을 뺀 이름은 부르는 말이 붙었을 때만 ('하늘'처럼 흔한 낱말인 이름이 있다)
    out = out.replace(new RegExp(`(?<![가-힣])${esc(own.slice(1))}(?=\\s?(?:씨|님|군|양|학생|기자|선수))`, "g"), "학생");
  } else if (own.length === 2) {
    out = out.replace(new RegExp(`(?<![가-힣])${esc(own)}`, "g"), "학생");
  }
  for (const name of who.others ?? []) if (name.length >= 3 && name !== own) out = out.replaceAll(name, "친구");
  return out;
}

const LINK_KEY = /(_url|_link)$/;
function outputKind(f: { key: string; kind: string }): string {
  if (f.kind === "image" || f.kind === "relay_draw") return "그림";
  if (LINK_KEY.test(f.key)) return "링크";
  if (["text", "long", "list", "rows", "choice", "multi", "cloze"].includes(f.kind)) return "글";
  return "참여 기록";
}

/** 학생이 낸 rows/list(JSON) 값을 한 줄 글로 (값만, 길이 제한) */
export function flattenAnswer(value: string): string {
  const v = value.trim();
  if (!/^[[{]/.test(v)) return v;
  try {
    const out: string[] = [];
    const walk = (x: unknown) => {
      if (typeof x === "string") {
        if (x.trim()) out.push(x.trim());
      } else if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === "object") Object.values(x).forEach(walk);
    };
    walk(JSON.parse(v));
    // 점수 같은 숫자 칸과 사람을 가리키는 말(○○쌤·선생님)은 뺀다
    return [...new Set(out.filter((s) => !/^[+-]?\d+(\.\d+)?점?$/.test(s) && !/(쌤|선생님)$/.test(s)))].join(", ");
  } catch {
    return v;
  }
}

/** 칸 묶음별로 (차시를 가로질러) 한 번만 센다 */
function filledByKey(records: StudentSessionRecord[]) {
  const map = new Map<string, { key: string; kind: string; len: number }>();
  for (const r of records) for (const f of r.filled ?? []) map.set(f.key, f);
  return map;
}

/**
 * 주제선택 요약: 영역별 [N문장 근거] 덩어리. 참여한 활동·산출물 종류·글 분량만 싣고,
 * 학생 글은 의견형 칸(shared)만 짧게. 영역에 기록이 없으면 그 덩어리를 뺀다. 다 없으면 "".
 */
export function summarizeMtDomains(records: StudentSessionRecord[], opts: { seed?: string } = {}): string {
  const filled = filledByKey(records);
  const shared = new Map<string, string>();
  for (const r of records) for (const s of r.shared ?? []) if (MT_SHAREABLE_KEYS.has(s.key) && s.value.trim()) shared.set(s.key, s.value);
  const seed = opts.seed ?? "";

  const lines: string[] = [];
  let order = 0;
  let acts = 0;
  for (const domain of MT_DOMAINS) {
    // 영역마다 그 학생이 가장 많이·구체적으로 한 활동을 앞에 (의견형 답이 있으면 우선).
    // 비슷하면 학번 시드로 순서를 흔들어 학생마다 대표 활동이 갈리게 한다 (2026-12-16 교사 3차 피드백).
    const picked = domain.activities
      .map((act) => {
        const got = act.keys.map((k) => filled.get(k)).filter((f): f is NonNullable<typeof f> => !!f);
        const chars = got.filter((f) => outputKind(f) === "글").reduce((n, f) => n + f.len, 0);
        const opinions = act.keys.filter((k) => shared.has(k));
        const score = Math.min(chars, 300) + got.length * 20 + opinions.length * 250 + (seededHash(`${seed}|${act.name}`) % 60);
        return { act, got, chars, opinions, score };
      })
      .filter((x) => x.got.length > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, MT_ACTS_PER_DOMAIN);
    if (picked.length === 0) continue;

    const body: string[] = [];
    picked.forEach(({ act, got, chars, opinions }, i) => {
      const kinds = [...new Set(got.map(outputKind))];
      const amount = chars > 0 ? `, 글 약 ${Math.round(chars / 10) * 10 || chars}자` : "";
      body.push(`  - ${act.say ?? act.name} (낸 것: ${kinds.join("·")}${amount})${i === 0 ? " [대표 활동]" : ""}`);
      for (const k of opinions) {
        const t = flattenAnswer(shared.get(k) ?? "").replace(/\s+/g, " ");
        if (t) body.push(`    학생 의견: ${t.length > MT_SHARE_MAX ? `${t.slice(0, MT_SHARE_MAX)}…` : t}`);
      }
    });
    order += 1;
    acts += picked.length;
    lines.push(`[${order}문장 근거: ${domain.name} 영역 / 길러진 역량 후보: ${domain.competency}]`, ...body);
  }
  if (order === 0) return "";
  // 문장 수를 숫자로 못 박지 않으면 네 문장(200자 안팎)으로 줄여 쓴다 (2026-12-17 확인)
  const least = Math.min(5, acts);
  const most = Math.min(6, acts);
  lines.push(`[이 학생 글의 문장 수] ${least === most ? most : `${least}~${most}`}문장`);
  // 학생마다 끝맺음이 같은 순서로 나오지 않게 후보 순서를 시드로 섞어 건넨다
  const endings = [...MT_ENDINGS].sort((a, b) => seededHash(`${seed}|${a}`) - seededHash(`${seed}|${b}`));
  lines.push(`[이 학생 글의 끝맺음 후보(앞에서부터 골라 쓴다)] ${endings.join(", ")}`);
  return fixActivityNames(lines.join("\n"));
}

/** 영역마다 요약에 싣는 활동 수 (대표 1개 + 예비 1개) */
const MT_ACTS_PER_DOMAIN = 2;
/** 주제선택 끝맺음 후보 (같은 끝맺음은 한 번만) */
// 2026-12-18 교사: 담백하게. 과장된 말(돋보임, 함양함, 형성함)을 빼고 평이한 말로
// 2026-12-18 교사 2차: 어려운 한자어 역량(자기 이해의 방법을 익힘 등) 대신 쉬운 말로 맺는다
const MT_ENDINGS = ["시간을 가짐", "기회를 가짐", "알게 됨", "해 봄", "활동에 참여함", "이해함", "배움", "태도를 보임"];

/** 학번 시드용 작은 해시 (FNV-1a). 같은 입력이면 늘 같은 값 */
function seededHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * 주제선택 문체 예시 (2026-12-16 교사 2차 피드백을 반영해 짧게 쪼갠 본).
 * 한 문장 = 활동 하나 + 배운 점, 연결어미 하나까지, 끝맺음은 모두 다르게, 작품명은 작은따옴표.
 * 문체만 보이는 예시라 활동 이름뿐이고 학생 글은 없다.
 * 2026-12-17: 여섯 문장 중 넷이 '~며 ~하는 (역량)을 ~함' 한 틀이라 여는 방식과 맺는 방식을 섞었다.
 * 2026-12-18 교사: 담백한 '활동 -> 한 일 -> 역량' 틀로. 한 문장 70자 안팎, 활동 하나·역량 하나, 끝맺음은 모두 다르게.
 */
export const MT_STYLE_EXAMPLE =
  "끈기, 배려심을 자신의 강점으로 꼽으며 자기를 이해하는 시간을 가짐. " +
  "디자인 도구로 감정 캐릭터를 만들어 감정을 그림으로 표현해 봄. " +
  "갈등 상황을 양쪽 입장으로 나누어 살피며 다른 생각을 이해함. " +
  "신뢰를 관계에서 소중한 덕목으로 골라 캘리그래피로 꾸미며 친구를 존중하는 기회를 가짐. " +
  "학교 상점과 벌점 기준을 직접 제안하며 규칙을 함께 정하는 활동에 참여함. " +
  "실패 경험을 노랫말로 바꾸어 곡을 만들며 다시 일어서는 법을 알게 됨.";

const MT_FORMAT_RULE = [
  "[주제선택 형식] 이 형식이 [기재 요령]의 분량 규칙보다 앞선다.",
  "- [활동 기록]의 'N문장 근거' 덩어리(자기·대인관계·공동체·마음건강 영역)를 순서대로 쓴다. 영역마다 [대표 활동] 하나로 한 문장을 쓰고, [이 학생 글의 문장 수]에 모자라면 같은 영역의 다른 활동으로 문장을 더한다. 모든 활동을 넣지 않아도 된다. 없는 영역의 문장은 쓰지 않는다.",
  "- 학생마다 글이 달라야 한다. '학생 의견' 줄이 있으면 그 구체 내용(고른 덕목, 강점, 규칙 아이디어, 게임 전략 등)을 글 전체에서 1~2곳 이상 짧게 녹여 쓴다. 끝맺음은 [이 학생 글의 끝맺음 후보]를 앞에서부터 보되 목적어와 어울리는 것만 고르고, 어울리는 것이 없으면 다른 말로 맺는다. (어색한 예: 회복탄력성을 깨달음, 태도를 학습함, 자기 이해의 방법을 익힘)",
  "- 한 문장에는 활동 하나와 그 활동에서 배운 점만 담는다. 연결어미(~하고, ~하며, ~하여, ~면서)는 한 문장에 하나까지, 한 문장은 70자 안팎으로 짧게 쓴다.",
  "- [활동 기록]의 '- 활동 이름' 줄은 저마다 다른 활동이다. 서로 다른 두 활동을 'A와 B를 세우는 활동'처럼 한 목적어·한 동사로 합치지 않는다. 활동 하나는 그 활동의 실제 내용에 맞는 동사로 쓴다.",
  "- 역량은 '길러진 역량 후보'에서 그 활동에 맞는 것만 골라 쓰고 부풀리지 않는다. 역량은 한 문장에 하나, 짧고 평이하게 쓴다.",
  "- 학생의 감정·속마음·개인 사정은 쓰지 않는다. 참여한 활동과 만든 것(글·그림·링크), 의견형 답(학생 의견)만 쓴다.",
  "- 사람 이름(친구·선생님)은 쓰지 않는다. 학생 의견이 장난스럽거나 부정적이면 그 내용은 옮기지 말고 참여 사실만 쓴다.",
  "- 상표 이름(캔바·Suno 등)은 일반 명칭(디자인 도구, 음악 생성 AI)으로 쓴다.",
  "- 학생이 만든 작품(산출물)의 이름은 작은따옴표로 감싼다. (예: 학생이 지은 노래 제목) 감정 글·마음일기 원문은 절대 따옴표로 옮기지 않는다.",
  "- 문장 끝은 같은 말을 되풀이하지 말고 영역마다 다르게 맺는다. (예: ~하는 시간을 가짐, ~하는 기회를 가짐, ~을 알게 됨, ~해 봄, ~하는 활동에 참여함, ~을 이해함)",
  "- 줄바꿈 없이 띄어쓰기 한 칸으로 이어 쓴다. 전체 420자 안팎, 450자를 넘기지 않는다.",
  "- 기록에 있는 활동만 쓴다. 없는 활동은 지어내지 않는다.",
  "[문체 예시] 다른 학생의 글이다. 문장 길이·짜임·끝맺음·따옴표 쓰는 법만 본받고, 내용(활동·작품)은 절대 옮기지 말고 [활동 기록]에 있는 것만 쓴다.",
  `  ${MT_STYLE_EXAMPLE}`,
].join("\n");

// ------------------------------------------------------------ 진로탐색(인간과AI) 단계

/**
 * 진로탐색 생기부 = 6단계를 4문장으로 (2026-12-15 교사 확정, 1기·2기 공통).
 *  ① 아이디어 발견·구상 + 기획  ② 구현  ③ 피드백 반영(AI·동료·교사) + 디버깅  ④ 발표·공유
 * 차시 순서(구현 뒤 피드백)를 따라 묶었다.
 */
export const HAI_STAGES: { name: string; keys: { key: string; label?: string; textOk: boolean }[] }[] = [
  {
    name: "아이디어 발견·구상과 기획",
    keys: [
      { key: "problem_what", label: "발견한 불편", textOk: true },
      { key: "problem_who", label: "불편을 겪는 사람", textOk: true },
      { key: "mvp_one", label: "가장 작게 줄인 앱", textOk: true },
      { key: "mvp_must1", label: "꼭 필요한 기능", textOk: true },
      { key: "mvp_must2", label: "꼭 필요한 기능", textOk: true },
      { key: "mvp_must3", label: "꼭 필요한 기능", textOk: true },
    ],
  },
  {
    name: "구현",
    keys: [
      { key: "build_prompt", label: "AI 코딩 도구에 넣은 프롬프트", textOk: true },
      { key: "build_url", label: "만든 앱 링크 제출", textOk: false },
      { key: "deploy_url", label: "앱을 인터넷에 배포", textOk: false },
      { key: "shown_teacher", label: "만든 화면을 선생님께 보여 줌", textOk: false },
      { key: "grill_a1", label: "이 앱을 쓸 사람", textOk: true },
    ],
  },
  {
    /*
     * 2026-12-18 교사: 피드백을 받아 실제로 자기 앱을 고친 학생만 한 문장 더.
     * 출처가 기록으로 확인되는 칸만 싣는다 (AI 질문 -> fix2, 선생님 -> fix3·fix_teacher, 친구 -> fix5).
     * 스스로 점검(fix1·grill_a2), 출처가 섞인 칸(fix4·fix6), 계획(fix_plan·will_fix)은 싣지 않는다.
     */
    name: "피드백 반영",
    keys: [
      { key: "fix2", label: "AI 검토(AI가 준 질문)를 보고 고친 것", textOk: true },
      { key: "fix3", label: "교사 검토(선생님 피드백)를 보고 고친 것", textOk: true },
      { key: "fix_teacher", label: "교사 검토(선생님 피드백)를 보고 고친 것", textOk: true },
      { key: "fix5", label: "동료 검토(친구가 준 의견)를 보고 고친 것", textOk: true },
    ],
  },
  {
    // 2026-12-18 교사: 친구 앱을 살펴보거나 평가한 활동은 쓰지 않는다 (공유까지만)
    // 2026-12-19 교사: 발표자 명단에 있거나 친구 평가를 3개 이상 받은 학생만 이 덩어리를 싣는다.
    // 발표 소개말·대본은 [최종 앱] 덩어리로 옮겼다.
    name: "발표·공유",
    keys: [
      { key: "slides_url", label: "발표 자료 제출", textOk: false },
      { key: "rehearsal_done", label: "발표 리허설 점검", textOk: false },
    ],
  },
];

/** 발표했다고 보는 친구 평가 수 (2026-12-19 교사) */
export const HAI_PRESENTED_PEERS = 3;

/** 최종 앱과 견줄 때 빼는 틀 말 (발표 대본 틀, 만들기 프롬프트 틀) */
const HAI_TEMPLATE_WORDS =
  /\[[^\]]*\]|안녕하세요|제가 만든 앱을 소개합니다|이 앱은|의 불편함에서 시작했어요|그래서 이런 앱을 만들었습니다|주요 기능은|입니다|지금 실제 화면을 보여 드리겠습니다|여기서 앱을 열어 시연|만들면서 느낀 점은|들어주셔서 감사합니다|받은 피드백을 이렇게 반영했어요|또는 앞으로 개선할 점|을\(를\)|만들어줘|꼭 필요한 기능은|도 있으면 좋겠어|도 넣어줘/g;
const HAI_STOP_BIGRAMS = new Set(
  "기능 능은 필요 요한 있으 으면 좋겠 겠어 넣어 어줘 알려 려주 주는 하는 있는 에서 으로 니다 만들 들어 보여 화면 시연 소개 합니다 사람 이야".split(" "),
);
function topicBigrams(text: string): Set<string> {
  const out = new Set<string>();
  for (const word of text.replace(HAI_TEMPLATE_WORDS, " ").split(/[^가-힣]+/)) {
    for (let i = 0; i + 1 < word.length; i += 1) {
      const b = word.slice(i, i + 2);
      if (!HAI_STOP_BIGRAMS.has(b)) out.add(b);
    }
  }
  return out;
}
/** 두 글이 같은 앱 이야기인지: 틀 말을 빼고 한글 두 글자 조각이 하나라도 겹치면 같다고 본다 */
export function sharesHaiTopic(a: string, b: string): boolean {
  const ref = topicBigrams(b);
  for (const g of topicBigrams(a)) if (ref.has(g)) return true;
  return false;
}

/** 고친 점 칸에 적었지만 실제로 고친 것이 아닌 글 (없음, 다 고침, 못 고침, 칭찬만) */
const HAI_NOT_A_FIX = /^(?:없|딱히|다\s?고쳤|다\s?괜찮|못\s?고|모름|모르|굳|good|ok|-|x)/i;

/** 요약 머리의 [최종 앱] 덩어리 글 (앱 이름 일치 검사에 쓴다). 없으면 "" */
export function haiFinalAppRef(summary: string): string {
  const m = summary.match(/^\[최종 앱[^\n]*\]\n((?: {2}[^\n]*\n?)+)/m);
  return m ? m[1].trim() : "";
}

/**
 * 앱 주제(이름). 발표·공유 단계 것이 있으면 그것을, 없으면 기획 단계 것을 쓴다 (2026-12-15 교사 확정).
 *  1) final_pitch (발표에서 소개한 앱)  2) 발표 대본 [도입] 의 '소개합니다.' 뒷말  3) mvp_one (기획)
 */
export function pickHaiAppName(answers: Record<string, string | undefined>): { name: string; from: "발표" | "기획" } | null {
  const tidy = (s: string) => {
    const t = s.split("\n")[0].trim().replace(/\s+/g, " ").replace(/[.。!]+$/, "").replace(/['"‘’“”]/g, "");
    return t.length > 40 ? `${t.slice(0, 40)}…` : t;
  };
  const pitch = (answers.final_pitch ?? "").trim();
  if (pitch) return { name: tidy(pitch), from: "발표" };
  const intro = (answers.script ?? "").match(/\[도입\][^\n]*?소개합니다\.?\s*([^\n]+)/);
  if (intro && intro[1].trim()) return { name: tidy(intro[1]), from: "발표" };
  const plan = (answers.mvp_one ?? "").trim();
  if (plan) return { name: tidy(plan), from: "기획" };
  return null;
}

/** 글 칸 속 링크 주소 (https://..., 캔바 게시 주소, 흔한 도메인) */
const LINK_IN_TEXT = /https?:\/\/\S+|(?:[\w-]+\.)+(?:canva\.site|canva\.link|com|net|kr|site|link|app|io)(?:\/\S*)?/gi;

/** 칸마다 마지막(가장 늦은 차시) 값으로 (진로탐색은 한 활동 통을 모든 차시가 같이 쓴다) */
function latestAnswers(records: StudentSessionRecord[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const r of [...records].sort((a, b) => a.lessonNo - b.lessonNo)) {
    for (const w of r.worksheetAnswers) if (w.key && w.value.trim()) map.set(w.key, w.value);
  }
  return map;
}

/**
 * 진로탐색 요약: 앱 주제 + 단계별 [N문장 근거] 덩어리. 링크·AI 검토 원문은 싣지 않고 '했음'만.
 * 단계에 기록이 없으면 그 덩어리를 뺀다. 다 없으면 "".
 */
export function summarizeHaiStages(records: StudentSessionRecord[]): string {
  const answers = latestAnswers(records);
  const filled = filledByKey(records);
  // 글 칸에 잘못 붙여 넣은 링크 주소는 AI 로 보내지 않는다 (2026-12-18: 고친 점 칸에 앱 링크만 낸 학생)
  const valueOf = (key: string) => (answers.get(key) ?? "").replace(LINK_IN_TEXT, " ").replace(/\s+/g, " ").trim();

  // 2026-12-19 교사: 최종 앱(발표 소개말·대본) 기록을 맨 앞에 두고 모든 문장을 그 앱 기준으로 쓴다
  const pitch = valueOf("final_pitch");
  const script = valueOf("script").replace(/\[[^\]]+\]/g, " ").replace(/\s+/g, " ").trim();
  const finalRef = [pitch, script].filter(Boolean).join(" ");
  const finalLines = [
    ...(pitch ? [`  발표에서 소개한 앱: ${clip(pitch)}`] : []),
    ...(script ? [`  발표 대본: ${clip(script)}`] : []),
  ];
  // 최종 앱과 겹치는 말이 없는 기획·만들기 기록은 접은 계획으로 본다.
  // 만들기 프롬프트와 '가장 작게 줄인 앱'이 다르면 그 칸과 거기 딸린 기능은 싣지 않고,
  // 발견한 불편처럼 말이 짧아 판단이 어려운 칸은 표시만 한다.
  const folded = (key: string) => !!finalRef && !!valueOf(key) && !sharesHaiTopic(valueOf(key), finalRef);
  const planFolded = folded("mvp_one");
  const drop = new Set<string>();
  if (folded("build_prompt")) drop.add("build_prompt");
  if (planFolded) for (const k of ["mvp_one", "mvp_must1", "mvp_must2", "mvp_must3"]) if (folded(k)) drop.add(k);
  const markFolded = new Set(["problem_what", "problem_who"].filter(folded));

  const presented =
    records.some((r) => r.presented) || Math.max(0, ...records.map((r) => r.peerReceived ?? 0)) >= HAI_PRESENTED_PEERS;

  const lines: string[] = [];
  let order = 0;
  for (const stage of HAI_STAGES) {
    if (stage.name === "발표·공유" && !presented) continue;
    const body: string[] = [];
    for (const k of stage.keys) {
      if (drop.has(k.key)) continue;
      const value = valueOf(k.key);
      // 피드백 반영 칸은 실제로 고친 글이 있을 때만 (빈 표시·했음만·'없음'·'다 고침'으로는 고쳤다고 쓰지 않는다)
      const done =
        stage.name === "피드백 반영" ? value.length >= 3 && !HAI_NOT_A_FIX.test(value) : !!value || filled.has(k.key);
      if (!done) continue;
      if (k.textOk && value) {
        const note = markFolded.has(k.key) ? " (최종 앱과 다른 접은 계획의 불편일 수 있다. 최종 앱과 다르면 쓰지 않는다)" : "";
        body.push(`  ${k.label}: ${clip(value)}${note}`);
      } else {
        body.push(`  ${k.label}`);
      }
    }
    if (stage.name === "발표·공유") body.unshift("  발표에서 앱을 소개함 (발표자 명단 또는 친구 평가로 확인)");
    if (body.length === 0) continue;
    order += 1;
    lines.push(`[${order}문장 근거: ${stage.name}]`, ...body);
  }
  if (order === 0 && finalLines.length === 0) return "";
  const app = pickHaiAppName(Object.fromEntries(answers));
  const head = app
    ? [`[앱 주제] '${app.name}' (${app.from} 단계 기준, 학생이 붙인 이름이다. 문구에는 기능이 드러나는 일반 이름으로 바꿔 작은따옴표로 쓴다)`]
    : [];
  const final = finalLines.length > 0 ? ["[최종 앱: 발표에서 소개한 앱이 기준이다. 모든 문장을 이 앱 기준으로 쓴다]", ...finalLines] : [];
  const foldNote = drop.size > 0 ? ["[접은 계획] 최종 앱과 다른 기획·만들기 기록은 뺐다. 다른 앱 이야기는 쓰지 않는다."] : [];
  return fixActivityNames([...head, ...final, ...foldNote, ...lines].join("\n"));
}

/** 진로탐색에서 앱을 만든 도구를 부르는 말 (2026-12-20 교사: '디자인 도구'는 디자인 작업으로 읽히므로 쓰지 않는다) */
export const HAI_TOOL_WORDS = ["AI 코딩 도구", "생성형 AI 도구"] as const;

/** 도구 이름을 학생마다 둘 중 하나로 맞춘다. 같은 학생은 늘 같은 말이고, 한 글 안에서 섞이지 않는다 */
export function varyHaiToolWord(text: string, seed = ""): string {
  const word = HAI_TOOL_WORDS[seededHash(`tool|${seed}`) % HAI_TOOL_WORDS.length];
  return text.replace(/생성형 AI (?:디자인 |코딩 )?도구|AI (?:디자인|코딩) 도구/g, word);
}

const HAI_FORMAT_RULE = [
  "[진로탐색 형식] 이 형식이 [기재 요령]의 분량 규칙보다 앞선다. (2026-12-19 교사 확정: 기획, 구현, 검토·수정, 공유·발표 4문장)",
  "- [최종 앱] 덩어리가 있으면 그 앱(발표에서 소개한 앱)이 이 학생의 최종 앱이다. 모든 문장을 이 앱 하나를 기준으로 쓰고, 최종 앱과 다른 앱의 불편·프롬프트·기능(접은 계획)은 쓰지 않는다.",
  "- [활동 기록]의 'N문장 근거' 덩어리 하나로 한 문장씩, 순서대로 쓴다. 근거 덩어리 수만큼만 쓰고(2~4문장), 없는 단계의 문장은 쓰지 않는다. 문장 수를 채우려고 지어내지 않는다.",
  "- (1) 기획: 어떤 불편을 발견해 어떤 앱을 기획했는지, 꼭 필요한 기능을 무엇으로 골랐는지 쓴다.",
  "- (2) 구현: AI 코딩 도구에 프롬프트를 써서 앱 화면을 만들고 링크를 제출하거나 배포한 과정을 쓴다.",
  "- (3) 검토·수정(이 덩어리가 있을 때만): 기록에 적힌 출처(AI 검토 / 교사 검토 / 동료 검토)를 밝히고 그것을 보고 최종 앱의 무엇을 고쳤는지 구체적으로 한 문장으로 쓴다. 여러 출처면 한 문장에 묶는다. (예: 동료 검토에서 받은 의견을 반영해 버튼 배치를 바꾸고 글씨를 키워 앱을 수정함.) 적힌 내용이 실제로 고친 것이 아니거나 최종 앱이 아닌 다른 앱 이야기면 이 문장은 쓰지 않는다. 기록에 없는 출처나 고친 점은 지어내지 않는다.",
  "- (4) 공유·발표(이 덩어리가 있을 때만): 발표 자료와 대본으로 최종 앱을 소개하고 실제 화면을 시연한 활동을 쓴다. 이 덩어리가 없으면 발표했다고 쓰지 않는다. 친구 앱을 살펴보거나 평가·체험·감상한 활동은 쓰지 않는다.",
  "- [형식 예시] 다른 학생의 글이다. 짜임만 보고 내용은 절대 옮기지 않는다.",
  "  지정된 층에서 식사하지 않아 급식이 늦어지는 문제를 해결하고자 큐알 인식과 출입 구분 알림 기능을 담은 '급식실 출입 관리 앱'을 기획함. AI 코딩 도구에 기능 관련 프롬프트를 입력하여 문 열림과 안내 소리가 구현된 앱 화면을 제작함. 교사 검토 의견을 반영하여 스캔 허용과 거부 상황을 직접 확인하는 시뮬레이션 기능을 넣어 수정함. 발표 자료와 대본을 준비해 기획 의도와 주요 기능을 차례대로 설명하며 공유함.",
  "  자원을 모아 돛단배를 만들어 섬을 탈출하는 과정을 다룬 '섬 탈출 게임'을 기획하고 자원 채취와 제작 기능을 구성함. AI 코딩 도구에 원하는 기능에 관한 프롬프트를 입력해 게임 화면을 구현함. 교사 검토 의견을 반영해 튜토리얼을 추가하여 완성도를 높임. 발표 대본을 준비해 앱의 기획 의도와 주요 기능을 소개하고 실제 화면을 시연함.",
  "- 앱 이름은 [앱 주제]에 있는 학생이 붙인 이름(고유한 이름, 영어·신조어, 버전 번호, 긴 설명)을 그대로 쓰지 말고 기능이 드러나는 짧은 일반 이름으로 바꿔 작은따옴표로 감싸 한 번 이상 쓴다. 이미 일반적인 이름이면 그대로 써도 된다. (예: '냠냠알리미 2.0' -> '급식 안내 앱', '오늘 날짜를 누르면 급식 메뉴가 뜨는 앱' -> '급식 메뉴 안내 앱', '자동차 게임' -> '자동차 경주 게임') 이름 뒤에 '앱'을 한 번 더 붙이지 않고, 이름과 기능 설명이 같은 말을 되풀이하지 않게 한다. 다른 말에는 따옴표를 쓰지 않는다.",
  "- 상표 이름(캔바 등)은 일반 명칭(AI 코딩 도구)으로 쓴다. 디자인 작업으로 읽히지 않게 '디자인 도구'라고는 쓰지 않는다. 앱의 자료를 저장하는 '캔바 시트'나 '시트'는 '데이터베이스'로 쓴다. 링크 주소는 쓰지 않는다.",
  "- 어려운 영어·게임 용어는 학생이 그대로 적었어도 쉬운 우리말로 바꿔 쓰고, 앱 이름에도 쓰지 않는다. (예: 슬라이드 -> 발표 자료, 튜토리얼 -> 사용 방법 안내 또는 게임 방법 안내, 가이드 -> 안내서, 플랫폼 -> 사이트, 웹 -> 인터넷, 데이터 -> 정보, 필터링 -> 걸러 내는, 시뮬레이션 -> 모의 실행, 스캔 -> 인식, 캡처 -> 화면 저장, 체크리스트 -> 점검표, 포인트 -> 점수, 시스템 -> 방식, 패턴 -> 공격 방식, 레이스 -> 경주, 그랑프리 -> 경주 대회, 디펜스 -> 방어, 게임오버가 되는 -> 게임이 끝나는, 부스트 -> 능력 강화, 아이템 -> 물건, 랜덤 -> 무작위, 타일 -> 조각, 채보 -> 악보, 리프팅 -> 공 차올리기, 러닝 -> 달리기) 프롬프트, 링크, 메뉴, 버튼, 알람, 퀴즈, 타이머, 캐릭터처럼 익숙한 말은 그대로 쓴다.",
  "- 각 문장은 '~함'으로 끝내고, 줄바꿈 없이 띄어쓰기 한 칸으로 이어 쓴다. 2~4문장, 400자를 넘기지 않는다.",
  "- 학생 기록에 있는 내용만 근거로 쓴다. 없는 내용은 지어내지 않는다.",
].join("\n");

/**
 * 주제선택·진로탐색 쉬운 말 규칙 (2026-12-18 교사 2차). 정보는 마감이라 넣지 않는다.
 * 교사 예: '자신의 강점을 찾아보는 활동에서 수학과 배려심 같은 특성을 스스로 정리하며 자기 이해의 방법을 익힘.'
 *  -> '수학, 배려심을 자신의 강점으로 꼽으며 자기를 이해하는 시간을 가짐.'
 */
export const PLAIN_RULE = [
  "[쉬운 말] 이 규칙이 [문장 다듬기]의 문장 틀과 끝맺음 예시보다 앞선다.",
  "- 학생이 실제로 쓴 내용(꼽은 강점, 고른 덕목, 감정 낱말, 규칙 아이디어, 앱 주제 등)이 있으면 문장 맨 앞에 먼저 쓰고, 활동 설명은 그 뒤에 짧게 붙이거나 뺀다. '~하는 활동에서 ~을 정리하며'보다 '[실제 내용]을 [무엇으로] 꼽으며 / 골라' 순서를 먼저 쓴다. (예: 수학, 배려심을 자신의 강점으로 꼽으며 자기를 이해하는 시간을 가짐.)",
  "- '~ 같은 특성', '~과 같은 상황', '~와 같은 점'처럼 예를 들거나 빗대는 '같은 ~'을 쓰지 않는다. 내용을 바로 쓴다. ('같은 반', '같은 모둠'처럼 '동일한'을 뜻할 때만 쓴다)",
  "- 어려운 한자어 역량 표현(자기 이해의 방법을 익힘, ~의 방법을 익힘, ~의식을 기름, ~의 폭을 넓힘, ~능력을 함양함)을 쓰지 않고 쉬운 말로 맺는다. (예: 자기를 이해하는 시간을 가짐, ~하는 기회를 가짐, ~하는 활동에 참여함, ~을 알게 됨, ~해 봄)",
  "- 같은 끝맺음(예: 시간을 가짐, 알게 됨)은 한 학생 글에 한 번만 쓴다.",
  "- '손글씨'라는 말은 쓰지 않고 '캘리그래피'로 쓴다.",
  "- 찾아보고 조사하는 활동은 '~음을 / ~함을 / ~하기를' 같은 명사형 목적어로 쓰지 않는다. '~(으)ㄴ 사례를 찾아보며', '~다는 것을 알아보며', '[구체 대상]을 조사하며'처럼 쓴다. '다르다는 사례'보다 '다른 사례'처럼 꾸미는 꼴을 먼저 쓴다. (나쁜 예: 나라마다 손가락의 뜻이 다름을 찾아보며 -> 좋은 예: 같은 손가락이라도 나라마다 다른 뜻을 가지고 있다는 사례를 찾아보며 / 같은 손동작이라도 문화마다 뜻이 다른 사례를 조사하며)",
  "- '손짓', '손가락짓'은 쓰지 않고 '손동작', '손가락 동작'으로 쓴다. 몸 전체를 쓰는 동작이면 '몸짓'으로 쓴다.",
  "- '손 흔들기 동작', '엄지 세우기 동작'처럼 '~기'에 '동작'을 붙이지 않고 '손을 흔드는 동작', '엄지를 세우는 동작'처럼 쓴다.",
  "- 뒤에 오는 동사가 무엇이든(배움, 알게 됨, 이해함, 깨달음, 느낌, 확인함, 생각함 등) '~음을 / ~함을 / ~됨을 / ~있음을 / ~없음을' 같은 명사형 목적어를 쓰지 않는다. '~다는 사실을', '~다는 것을', 자연스러우면 '~(으)ㄴ 사례를'로 쓰고, 한 학생 글에서 '~다는 사실을'이 거듭되면 '~다는 것을'과 섞는다. (나쁜 예: 자신의 이익만 좇으면 안 됨을 배움 -> 좋은 예: 자신의 이익만 좇으면 안 된다는 사실을 배움) 마음, 이야기, 기쁨, 믿음처럼 원래 명사인 말은 그대로 쓴다.",
].join("\n");

/**
 * 쉬운 말 검사: 예를 들거나 빗대는 '같은 ~' 군더더기 (2026-12-18 교사: "~같은 특성 이런 이야기는 뺍시다").
 * '~과/와 같은 [명사]', '~ 같은 [명사]'를 모두 잡고, '같은 반', '같은 모둠'처럼 '동일한'을 뜻하는 말만 둔다.
 */
const SAME_NOUNS = "반|모둠|학급|학년|학교|팀|조|짝|편|주제|목표|자리|날|시간|수업|문제|동네";
const SAME_TAIL = "을|를|이|가|은|는|의|에서|에게|에|과|와|도|으로|로|끼리|마다|부터|까지";
// '같은 손가락이라도', '같은 손을 흔드는 동작이라도'처럼 세 낱말 안에 '~이라도/라도'가 오면 '동일한' 뜻이라 둔다 (교사 예시).
// 사이 낱말이 '~고/~며/~서'로 끝나면 다른 문장 마디라 예외로 보지 않는다.
const LIKE_FILLER = new RegExp(`같은\\s(?!(?:${SAME_NOUNS})(?:${SAME_TAIL})?(?![가-힣]))(?!(?:(?![가-힣]*[고며서](?![가-힣]))[가-힣]+\\s){0,2}[가-힣]+(?:이라도|라도)(?![가-힣]))[가-힣]+`, "g");
/**
 * 쉬운 말 검사: 명사형 목적어 (2026-12-18 교사).
 * '-음을/-함을/-됨을/-있음을' 꼴은 뒤 동사와 상관없이 잡는다 ('안 됨을 배움', '다름을 찾아보며', '중요함을 깨달으며').
 * '-하기를' 꼴은 찾기·조사 동사 앞에서만 잡는다 ('배려하기를 알아보며').
 * '-함을, -다름을'은 '규칙이 필요함을', '뜻이 다름을'처럼 앞에 주어(~이/~가)가 있을 때만 잡는다.
 * 성실함·친절함·침착함·편안함처럼 굳은 말, '다름을 인정하는', 마음·기쁨·믿음·도움·게임·마음가짐 같은 원래 명사는 두지 않는다.
 * '마음을 이해하며', '이야기를 찾아보며', '자기를 이해하며'처럼 원래 명사인 말은 두지 않는다.
 */
const FIND_VERB = "(?:(?:스스로|직접|함께|꼼꼼하게|꼼꼼히|자세히|다시)\\s)?(?:찾아|알아|조사|살펴|깨달|이해하|이해함|발견|확인|느끼|느낌|인식)";
const NOMINAL_OBJECT = new RegExp(
  `(?:있음|없음|았음|었음|였음|쓰임|것임|뿐임|때문임|안\\s됨|[가-힣]됨|(?:라|커|아|어|해|워|여|껴)짐)을\\s[가-힣]|[가-힣][이가]\\s(?:[가-힣]+\\s)?(?:다름|같음|[가-힣]+함)을\\s[가-힣]|[가-힣](?:하기|되기|지기|보기|주기|우기|르기|리기|키기|누기)를\\s${FIND_VERB}`,
);

/** 쉬운 말 검사: 어려운 한자어 역량 표현 */
const HARD_PHRASES: [string, RegExp][] = [
  ["~의 방법을 익힘", /의\s방법을\s익/],
  ["~의식을 기름", /의식을\s(?:기르|기름|키|넓|함양|높)/],
  ["~의 폭을 넓힘", /의\s폭을\s넓/],
  ["함양", /함양/],
  ["~능력을 신장함", /신장(?:함|하)/],
];

/**
 * 진로탐색 앱 이름 일반화 (2026-12-18 교사: 앱 이름이 너무 구체적이다).
 * 학생이 붙인 이름이 일반 이름이 아니면(영어·숫자, 13자 넘는 긴 설명, '앱·게임' 같은 말로 끝나지 않음) 결과에 그대로 나오면 다시 쓰게 한다.
 */
export function isProperAppName(name: string): boolean {
  const n = name.trim();
  if (!n) return false;
  if (/[A-Za-z0-9]/.test(n) || n.length > 12) return true;
  // 띄어쓰기 없이 붙인 긴 이름은 지어낸 이름으로 본다 (수학대리로봇, 너래신청앱)
  if (!/\s/.test(n) && n.length >= 6) return true;
  return !/(?:앱|게임|사이트|어플|챗봇|프로그램|로봇)$/.test(n);
}

/** 진로탐색 요약 머리의 [앱 주제] 이름 가운데 결과에 그대로 쓰면 안 되는 것 */
export function haiNamesToAvoid(summary: string): string[] {
  const m = summary.match(/^\[앱 주제\] '([^'\n]+)'/m);
  return m && isProperAppName(m[1]) ? [m[1].trim()] : [];
}

/** 주제선택·진로탐색 문구 글자 수 상한 (정보와 같게 450자 = 1350바이트, NEIS 1500바이트 안) */
export const ELECTIVE_COMMENT_MAX = 450;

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

// ------------------------------------------------------------ 서술 강도 (상/중/하)

/**
 * 서술 강도 (2026-12-18 교사 요청). 학생 수준에 따라 문장 세기를 살짝 다르게 한다.
 *  상: 한 일에 '정확하게', '근거를 들어', '스스로' 같은 사실형 표현을 한두 곳 더한다
 *  중: '표현함', '설명함'처럼 평이하게
 *  하: '표현하려고 노력함', '참여하며 ~을 알아감'처럼 노력·과정 중심 (부정적인 말 금지)
 * 교사 전용 값이다. recordComments(교사 API)에만 저장하고 학생 화면·CSV 에는 내보내지 않는다.
 */
export type Level = "상" | "중" | "하";
export const LEVELS: readonly Level[] = ["상", "중", "하"];
export function isLevel(value: unknown): value is Level {
  return value === "상" || value === "중" || value === "하";
}

/**
 * 자동 추정 경계 (점수 0~100). 2026-12-18 1기·2기 실제 기록으로 맞춘 값.
 * 주제선택은 칸이 많고 대부분 끝까지 해서, 분량·칸 수 만점을 높여야 상이 몰리지 않는다.
 */
export const LEVEL_CUTS = { 상: 75, 중: 45 } as const;
/** 선택과목 글 분량 만점 기준 (글자) */
const LEVEL_VOLUME_FULL = { mt: 1800, hai: 900 } as const;
/** 선택과목 낸 칸 수 만점 기준 */
const LEVEL_OUTPUTS_FULL = { mt: 70, hai: 20 } as const;

/**
 * 서술 강도 자동 추정. 학생 기록에 이미 있는 신호만 쓴다 (AI 를 부르지 않는다).
 *  정보: 우수 점수(scoreExcellence)를 그대로 쓴다 - 수행평가 칸을 채운 비율 40, 글 분량 30,
 *        AI 답을 검토하고 다듬은 흔적(AI 질문에 답함, 빠진 점 찾기, 실물 시험 뒤 고침, 코드 다듬기) 30.
 *  주제선택·진로탐색: 차시 참여율 50(결석·미제출 차시는 참여 안 함으로 센다), 글 분량 35, 낸 칸 수 15.
 *        진로탐색은 친구 앱 평가를 낸 칸 수에 더한다.
 * 교사가 화면에서 바꾸면 그 값이 이긴다.
 */
export function estimateLevel(
  records: StudentSessionRecord[],
  kind: SubjectKind,
): { level: Level; score: number; reasons: string[] } {
  const pick = (score: number): Level => (score >= LEVEL_CUTS.상 ? "상" : score >= LEVEL_CUTS.중 ? "중" : "하");
  if (kind === "info") {
    const { score, reasons } = scoreExcellence(records);
    return { level: pick(score), score, reasons };
  }
  const total = records.length;
  const done = records.filter((r) => r.written).length;
  const filled = filledByKey(records);
  const chars = [...filled.values()].filter((f) => outputKind(f) === "글").reduce((n, f) => n + Math.min(f.len, 400), 0);
  const peer = Math.max(0, ...records.map((r) => r.peerReviews ?? 0));
  const outputs = filled.size + (kind === "hai" ? Math.min(peer, 5) : 0);
  const completion = total ? done / total : 0;
  const score = Math.round(
    completion * 50 + Math.min(chars / LEVEL_VOLUME_FULL[kind], 1) * 35 + Math.min(outputs / LEVEL_OUTPUTS_FULL[kind], 1) * 15,
  );
  return {
    level: pick(score),
    score,
    reasons: [`차시 ${done}/${total} 참여`, `글 약 ${Math.round(chars / 10) * 10}자`, `낸 칸 ${outputs}개`],
  };
}

const LEVEL_RULES: Record<Level, string> = {
  상: "상: 한 일을 구체적으로 쓰고, '정확하게', '근거를 들어', '스스로', '꼼꼼하게' 같은 사실을 나타내는 말을 글 전체에서 한두 곳만 더한다. (예: 근거를 들어 설명함, 정확하게 표현함) 평가하는 꾸밈말 금지는 그대로다.",
  중: "중: '표현함', '설명함', '정리함'처럼 한 일을 평이하게 쓴다. 칭찬하는 부사는 쓰지 않는다.",
  하: "하: '표현하려고 노력함', '참여하며 ~을 알아감'처럼 노력과 과정을 중심으로 쓴다. 못한 점, 부족함 같은 부정적인 말은 절대 쓰지 않는다.",
};

/** 요약 끝에 붙이는 서술 강도 지시 한 줄 */
export function levelLine(level: Level): string {
  return `[서술 강도] ${LEVEL_RULES[level]}`;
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
 * 제출물이 없는 덩어리는 아예 싣지 않는다 - 그 문장은 빠진다 (2026-12-13 교사 확정, [확인 필요] 표시 안 씀).
 * 네 덩어리가 모두 없으면 빈 문자열 - 문구를 만들지 않고 '자료 부족' 으로 둔다.
 */
export function summarizeInfoPerformance(
  records: StudentSessionRecord[],
  excellent?: { reasons: string[] },
): string {
  const lines: string[] = [];
  let order = 0;
  for (const part of INFO_PARTS) {
    const body: string[] = [];
    const got = answersFor(records, part.activityId, part.keys);
    for (const { label, value } of got.values()) body.push(`  ${label}: ${clip(value)}`);
    if ("codeKey" in part) {
      const vibe = vibeFor(records, part.codeKey);
      if (vibe) {
        const a = analyzeMakecode(vibe.code);
        if (a.sensors.length + a.actuators.length > 0) {
          body.push(
            `  제출 코드 분석: 입력 ${a.sensors.join(", ") || "없음"} / 출력 ${a.actuators.join(", ") || "없음"}` +
              ` / 조건문 ${a.ifs}개, 반복 ${a.loops}개 / AI에게 고쳐 달라고 한 횟수 ${vibe.tries}번${vibe.mine ? ", 자기 코드를 붙여 고침" : ""}`,
          );
        }
      }
    }
    if (body.length === 0) continue;
    order += 1;
    lines.push(`[${order}문장 근거: ${part.name}]`, ...body);
  }
  if (order === 0) return "";
  if (excellent) {
    lines.push(`[${order + 1}문장 근거: 우수 학생 (마지막 문장)]`);
    for (const reason of excellent.reasons) lines.push(`  ${reason}`);
  }
  return fixActivityNames(lines.join("\n"));
}

/** 정보 과목 형식 지시 - [기재 요령]의 분량(약 2문장·200자)보다 앞선다 */
const INFO_FORMAT_RULE = [
  "[정보 과목 형식] 이 형식이 [기재 요령]의 분량 규칙보다 앞선다.",
  "- [활동 기록]의 'N문장 근거' 덩어리 하나로 한 문장씩, 순서대로 쓴다. 근거 덩어리 수만큼만 쓰고, 없는 덩어리의 문장은 쓰지 않는다.",
  "- 진로직업 기사: 미래 직업 기사를 쓴 활동을 자연스럽게 묘사하고 기사에서 다룬 변화를 넣는다.",
  "  · '희망 직업으로 정하고', '희망 직업으로 골라' 처럼 대놓고 쓰는 표현은 쓰지 않는다. (좋은 예: 웹툰작가의 미래 작업 현장을 상상해 AI와 함께 그리는 모습을 기사로 씀)",
  "  · 학생의 희망 직업과 기사 내용이 서로 맞지 않으면(예: 운동선수 희망인데 음식 기사) 직업은 빼고 기사 내용만 쓴다.",
  "- 디지털 윤리: 학생이 직접 쓴 사례·원인·예방 주장을 넣는다.",
  "- 고른 문제와 주제: 누가·언제·무엇이 불편한지와 프로젝트 주제를 넣는다.",
  "- 센서·출력과 해결 방식: 제출 코드 분석의 센서·출력 이름과, 그것으로 문제를 어떻게 해결하는 프로그램을 짰는지 넣는다.",
  "- 우수 학생 문장(있을 때만, 맨 끝): 우수 근거를 보고 성실함·창의성·AI 결과를 검토해 다듬는 태도를 한 문장으로 쓴다.",
  "- 학생마다 다른 고유 내용(직업명, 주장, 문제, 센서 이름)을 꼭 넣고, 누구에게나 붙는 틀에 박힌 문장은 쓰지 않는다.",
  "- 명사만 줄줄이 엮은 개조식 문장을 쓰지 않는다. 조사를 알맞게 붙여 말하듯 매끄럽게 쓴다.",
  "  (나쁜 예: 생활 속 불편을 해결할 문제로 정의함 → 좋은 예: 컵라면을 끓일 때 시간을 자꾸 헷갈리는 불편을 풀고 싶은 문제로 삼음)",
  "- 프로젝트 주제(만든 작품 이름)는 작은따옴표로 감싼다. 작품 이름에만 쓰고 다른 말에는 따옴표를 쓰지 않는다.",
  "  (좋은 예: 사람이 다가올 때만 알맞게 작동하도록 돕는 '자동문 제작'을 프로젝트 주제로 정함)",
  "- '원두 갈기', '조명 만들기'처럼 '~기'로 끝나는 명사형 대신 '원두를 가는 일', '조명을 만들고자 함'처럼 동사를 살려 쓴다.",
  "- 문장 중간에 '~함을', '~함이'를 쓰지 않는다. (나쁜 예: 선생님의 지도가 필요함을 강조함 → 좋은 예: 선생님 지도의 필요성을 강조함)",
  "- 둘 이상을 나란히 쓸 때는 꼴을 맞춘다. (나쁜 예: 빌려주지 않는 예방과 알리는 대처 방안 → 좋은 예: 빌려주지 않는 예방 방안과 알리는 대처 방안)",
  "- 어려운 용어는 중학생이 아는 쉬운 말로 풀어 쓴다. (예: 동조 심리 → 남을 따라 하려는 마음, 방관자 효과 → 보고도 모른 척하는 태도)",
  "- 각 문장은 '~함'으로 끝내고, 줄바꿈 없이 띄어쓰기 한 칸으로 이어 쓴다. 4문장이면 350자, 5문장이면 420자 안팎.",
  "- 학생 제출물에 있는 내용만 근거로 쓴다. 없는 내용은 지어내지 않는다.",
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
/** 중학생에게 어려운 용어 → 쉬운 말 (2026-12-13 교사 요청). 뒤 조사는 바뀐 말 받침에 맞춰 고친다 */
const EASY_WORDS: [RegExp, string][] = [
  [/동조\s*심리/, "남을 따라 하려는 마음"],
  [/방관자\s*효과/, "보고도 모른 척하는 태도"],
  [/익명성/, "이름이 드러나지 않는 점"],
  [/경각심/, "조심하는 마음"],
];
const PARTICLES: Record<string, [string, string]> = {
  을: ["을", "를"], 를: ["을", "를"], 이: ["이", "가"], 가: ["이", "가"],
  은: ["은", "는"], 는: ["은", "는"], 과: ["과", "와"], 와: ["과", "와"],
  으로: ["으로", "로"], 로: ["으로", "로"],
};
function withParticle(word: string, particle: string): string {
  const pair = PARTICLES[particle];
  if (!pair) return word + particle;
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const jong = code >= 0 && code < 11172 ? code % 28 : 0;
  // 받침 없음 또는 (으로/로 에서) ㄹ 받침이면 뒤쪽 꼴
  const useSecond = jong === 0 || (pair[0] === "으로" && jong === 8);
  return word + (useSecond ? pair[1] : pair[0]);
}
export function easyWords(text: string): string {
  let out = text;
  for (const [re, easy] of EASY_WORDS) {
    out = out.replace(new RegExp(`${re.source}(으로|을|를|이|가|은|는|과|와|로)?`, "g"), (_m, particle?: string) =>
      particle ? withParticle(easy, particle) : easy,
    );
  }
  return out;
}

/**
 * 진로탐색: 어려운 영어·게임 용어 -> 쉬운 말 (2026-12-20 교사). 정보·주제선택에는 쓰지 않는다.
 * 프롬프트로 먼저 시키고, 남은 것은 이 표로 바꾼다. 뒤 조사는 받침에 맞춘다.
 */
const HAI_EASY_WORDS: [string, string][] = [
  ["(?:발표\\s)?슬라이드", "발표 자료"],
  ["(?:캔바\\s?|스프레드\\s?)?시트", "데이터베이스"],
  ["튜토리얼", "사용 방법 안내"],
  ["가이드", "안내서"],
  ["플랫폼", "사이트"],
  ["웹", "인터넷"],
  ["데이터", "정보"],
  ["필터링", "걸러 내기"],
  ["시뮬레이션", "모의 실행"],
  ["스캔", "인식"],
  ["(?:화면\\s)?캡처", "화면 저장"],
  ["체크리스트", "점검표"],
  ["체크", "확인"],
  ["포인트", "점수"],
  ["그랑프리", "경주 대회"],
  ["레이스", "경주"],
  ["디펜스", "방어"],
  ["게임\\s?오버", "게임이 끝나는 상황"],
  ["부스트", "능력 강화"],
  ["아이템", "물건"],
  ["랜덤", "무작위"],
  ["머니", "돈"],
  ["타일", "조각"],
  ["채보", "악보"],
  ["리프팅", "공 차올리기"],
  ["러닝", "달리기"],
];
/** 낱말 앞뒤 경계. '스타일, 어머니, 파워포인트, 딥러닝, 데이터베이스, 가이드라인, 웹툰' 같은 다른 낱말은 건드리지 않는다 */
const HAI_WORD_END = "(?=$|[^가-힣]|[을를이가은는의에와과도로함한해할하됨된되]|으로)";
const HAI_EASY_RES = HAI_EASY_WORDS.map(
  ([src, easy]) => [new RegExp(`(?<![가-힣])${src}${HAI_WORD_END}(으로|을|를|이|가|은|는|과|와|로)?`, "g"), easy] as const,
);
export function haiEasyWords(text: string): string {
  let out = text;
  for (const [re, easy] of HAI_EASY_RES) {
    out = out.replace(re, (_m, particle?: string) => (particle ? withParticle(easy, particle) : easy));
  }
  // '발표 대본과 슬라이드' -> '발표 대본과 자료', '발표 자료와 슬라이드' -> '발표 자료'
  return out.replace(/발표 자료와 발표 자료/g, "발표 자료").replace(/(발표 [^.]{0,12}?(?:과|와) )발표 자료/g, "$1자료");
}
/** 문맥에 따라 바꿀 말이 달라 자동으로 못 바꾸는 말. 나오면 다시 쓰게 한다 */
const HAI_HARD_WORDS: [string, RegExp][] = [
  ["패턴(공격 방식, 움직임처럼 풀어 쓴다)", /(?<![가-힣])패턴/],
  ["시스템(방식, 앱처럼 풀어 쓴다)", /(?<![가-힣])시스템/],
  ["노트(음악 게임이면 음표로 쓴다)", /(?<![가-힣])노트(?:를|가)\s(?:누르|맞추|치|내려)/],
];

/**
 * 프로젝트 주제(작품 이름)를 작은따옴표로 감싼다 (2026-12-14 교사 요청).
 * 프롬프트로 먼저 시키고, 이것은 '…을/를 프로젝트 주제로' 꼴만 보장하는 좁은 안전망이다.
 * 'X 제작/개발/만들기' 는 두 낱말까지, 아니면 바로 앞 한 낱말만 감싼다. 이미 따옴표가 있으면 그대로.
 */
export function quoteProjectTopic(text: string): string {
  return text.replace(
    /(^|[\s(])((?:[가-힣A-Za-z0-9]+ )?(?:제작|개발|만들기)|[가-힣A-Za-z0-9]+)(을|를) 프로젝트 주제로/g,
    (_m, lead: string, topic: string, particle: string) => `${lead}'${topic}'${particle} 프로젝트 주제로`,
  );
}

export function fixActivityNames(text: string): string {
  return (
    easyWords(text)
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
 * AI 가 쓴 티가 나는 빗댄 말·관공서 말 가운데 생기부 문장에 나올 만한 것만 고른 금지어.
 * 출처: im-not-ai(humanize-korean, MIT) lexicon. '함양하다'는 교사가 쓰는 말이라 넣지 않는다.
 * 2026-12-18 교사: 과장·평가 꾸밈말(탁월한, 돋보임, 매우 등)도 금지어로 잡는다.
 */
const AI_WORDS: [string, RegExp][] = [
  ["탁월한", /탁월/],
  ["뛰어난", /뛰어나|뛰어난/],
  ["돋보임", /돋보/],
  ["인상적", /인상적/],
  ["깊이 있는", /깊이\s?있/],
  ["남다른", /남다른|남달리/],
  ["매우", /(?:^|\s)매우(?=\s)/],
  ["크게", /(?:^|\s)크게(?=\s)/],
  ["한층", /한층/],
  ["성숙한", /성숙/],
  ["진정성", /진정성/],
  ["놀라운", /놀라운|놀랍/],
  ["유감없이", /유감없이/],
  ["여정", /(?:^|\s)여정(?=[을를이의에으]|\s)/],
  ["디딤돌", /디딤돌/],
  ["버팀목", /버팀목/],
  ["도모하다", /도모(?:하|함)/],
  ["제고하다", /제고(?:하|함)/],
  ["견인하다", /견인(?:하|함)/],
  ["선사하다", /선사(?:하|함)/],
  ["발현하다", /발현/],
  ["고도화하다", /고도화/],
  ["~의 일환으로", /일환으로/],
  ["비로소", /비로소/],
  ["정성껏", /정성껏/],
  ["차근차근", /차근차근/],
];

/**
 * 전 과목 공통 문체 (2026-12-16 교사 피드백): 교사가 쓴 것처럼, 나열·같은 끝맺음·상투어·대시 없이.
 * 2026-12-17 교사 피드백: 관찰자 시점('나의' 금지), 활동 이름 풀어 쓰기, 같은 틀 반복 금지.
 * im-not-ai(humanize-korean, MIT) 윤문 기준에서 생기부에 맞는 것만 옮겼다. '~함' 종결과 글자 수가 먼저다.
 */
const COMMON_STYLE_RULE = [
  `[문장 다듬기] 교사가 직접 관찰해 쓴 것처럼 담백하게 쓴다. 장황하게 늘이거나 대단하게 꾸미지 않는다. 과장과 평가하는 꾸밈말(단단히, 따뜻하게, 폭넓게 등)로 문장을 부풀리지 않는다. 쓰지 않을 말: ${AI_WORDS.map(([w]) => w).join(", ")}.`,
  "- 문장 틀: [무슨 활동에서 / 무엇을 하며] + [구체적으로 한 것 하나] + [드러난 역량을 짧게]. 한 문장에 활동 하나, 역량 하나만 담고, 한 문장은 70자 안팎으로 쓴다. (예: 관계에서 소중한 덕목으로 신뢰를 골라 캘리그래피로 꾸미며 타인을 존중하는 태도를 보임.)",
  "- 역량은 짧고 평이하게 맺는다. (예: ~하는 태도를 보임, ~하는 방법을 익힘, ~을 이해함, ~을 기름) '~하는 ~하며 ~한'처럼 꾸밈말과 연결어미를 겹쳐 잇지 않는다.",
  "- 교사가 학생을 보고 쓰는 글이다. '나의, 내, 나를, 내가'는 쓰지 않고 '자신의'로 바꾸거나 뺀다. '자신의'는 한 문장에 한 번만 쓴다. ('나 전달법'은 활동 용어라 그대로 쓴다)",
  "- 활동 이름을 '~하기 활동에서'처럼 그대로 붙이거나 따옴표로 감싸지 않고 동사로 풀어 쓴다. (나쁜 예: 자신의 강점 찾기 활동을 통해 → 좋은 예: 자신의 강점을 찾아보는 활동에서 / 자신의 강점으로 끈기를 꼽고)",
  "- 활동 이름을 명사 나열로 쓰지 말고 무엇을 했는지 풀어 쓴다. (나쁜 예: 관계 덕목 캘리그래피에서 → 좋은 예: 관계에서 소중한 덕목 하나를 골라 캘리그래피로 표현하는 활동에서 / 관계에서 중요한 가치를 캘리그래피로 꾸며 보며) 작은따옴표는 학생이 붙인 작품 제목에만 쓴다.",
  "- 문장을 여는 말은 저마다 다르게 고른다. 모든 문장을 '~ 활동에서', '~ 활동을 통해'로 열지 말고 한 일, 만든 것, 고른 내용으로도 연다.",
  "- '~을 통해, ~을 바탕으로, ~에 대해'는 글 전체에서 저마다 한 번까지만 쓴다.",
  "- 명사 앞에 세 어절이 넘는 긴 꾸밈말을 달지 않는다. (나쁜 예: 스스로를 긍정적으로 바라보는 자기 이해의 방법을 익힘 → 좋은 예: 자신을 긍정적으로 바라보게 됨) 이중 피동('~되어지다')과 명사만 줄줄이 엮은 말도 쓰지 않는다.",
  "- 한 문장에는 활동을 한두 개만 담는다. 모든 활동을 한 문장에 넣으려고 '~하고, ~하며, ~하여'로 줄줄이 잇지 않는다. 연결어미는 한 문장에 두 개까지로 하고(과목 형식에 더 엄한 규칙이 있으면 그것을 따른다), 넘치면 활동을 고르거나 문장을 나눈다.",
  "- 서로 다른 활동을 'A와 B를 ~하는 활동'처럼 한 목적어·한 동사로 합치지 않는다. 활동마다 그 실제 내용에 맞는 동사로 따로 쓴다.",
  "- 같은 끝맺음 서술어(예: 보임, 익힘, 이해함, 기름, 배움)는 한 학생 글에서 한 번만 쓴다. 문장마다 끝을 다르게 맺는다.",
  "- 학생이 만든 작품의 이름·주제는 작은따옴표로 감싼다. 그 밖의 말에는 따옴표를 쓰지 않는다.",
  "- 긴 대시(줄표)는 쓰지 않는다. 꼭 이어야 하면 쉼표나 하이픈(-)을 쓴다.",
].join("\n");

/**
 * 주제선택 활동 이름의 머리말 (끝의 '~기' 동사 낱말을 떼고 마지막 두 낱말).
 * 예: '학교 감정 지도 그리기' -> '감정 지도', '상황별 감정 조절 전략 세우기' -> '조절 전략',
 * '자신의 뇌구조 그려 보기' -> '뇌구조' ('자신의'는 아무 문장에나 나오므로 머리말에서 뗀다)
 */
const MT_ACTIVITY_HEADS: { domain: number; act: number; head: string }[] = MT_DOMAINS.flatMap((d, di) =>
  d.activities.map((a, ai) => {
    const words = a.name.split(/\s+/);
    if (words.length > 2 && /기$/.test(words.at(-1) ?? "")) {
      const last = words.pop();
      if (last === "보기" && words.length > 2) words.pop(); // '그려 보기', '나눠 보기'
    }
    return { domain: di, act: ai, head: words.slice(-2).join(" ").replace(/^자신의 /, "") };
  }),
);

/** 한 문장에서 서로 다른 두 활동의 머리말이 '와/과'로 이어져 나오면 true */
export function mergesActivities(sentence: string): boolean {
  for (const a of MT_ACTIVITY_HEADS) {
    const at = sentence.search(new RegExp(`${a.head}(?:와|과) `));
    if (at < 0) continue;
    const rest = sentence.slice(at + a.head.length, at + a.head.length + 30);
    if (MT_ACTIVITY_HEADS.some((b) => (b.domain !== a.domain || b.act !== a.act) && b.head !== a.head && rest.includes(b.head))) return true;
  }
  return false;
}

/** 작은따옴표로 감싼 말 (작품·앱 이름). 짝이 맞는 것만 */
const QUOTED = /'[^'\n]{1,60}'|\u2018[^\u2019\n]{1,60}\u2019/g;

/** 앞에 조사 없이 붙어 '안'을 뜻하는 '내'가 되는 말 끝 ('학과 내'의 '과'처럼 조사와 닮은 것) */
const WITHIN_NOUN = /(?:국가|학과|교과|도로|회의|사이|놀이|종이|동아리|앱|게임|수업|학급|학교|모둠|교실|시간)$/;

/**
 * 학생이 스스로 쓴 듯한 1인칭을 찾는다. 없으면 null.
 * '하나의', '학급 내', '수업 내 활동', '나 전달법', '소리가 나는', '시간을 내 연습함'은 1인칭이 아니다.
 */
export function firstPersonIn(text: string): string | null {
  const word = text.match(/(?:^|[^가-힣A-Za-z0-9])(나의|나만의|나를|나에게|내가|저의|제가)(?![가-힣])/);
  if (word) return word[1];
  for (const m of text.matchAll(/(^|[^가-힣A-Za-z0-9])내 (?=([가-힣]+))/g)) {
    const before = text.slice(0, m.index).trimEnd();
    const prev = m[1].trim() === "" ? (before.match(/[가-힣A-Za-z0-9]+$/)?.[0] ?? "") : "";
    const next = m[2];
    if (WITHIN_NOUN.test(prev)) continue;
    // '~을 내 ~': '내다'의 활용일 수 있어 뒤에 마음·생각 같은 말이 올 때만
    if (/[을를]$/.test(prev) && !/^(?:마음|생각|경험|감정|강점|모습|삶|이야기|의견|일상|주변|장점)/.test(next)) continue;
    if (prev === "" || /(?:은|는|을|를|이|가|에|에서|에게|와|과|로|도|의|며|고|서|해|여)$/.test(prev)) return `내 ${next}`;
  }
  return null;
}

/** 확실한 1인칭 '나의·나만의'만 '자신의·자신만의'로 바꾼다. keepQuoted 면 작은따옴표 안(작품 이름)은 그대로 둔다 */
export function observerView(text: string, keepQuoted = true): string {
  const fix = (s: string) =>
    s.replace(/(^|[^가-힣A-Za-z0-9])나(의|만의)(?=\s)/g, (_m, lead: string, tail: string) => `${lead}자신${tail}`);
  if (!keepQuoted) return fix(text);
  let out = "";
  let at = 0;
  for (const m of text.matchAll(QUOTED)) {
    out += fix(text.slice(at, m.index)) + m[0];
    at = m.index + m[0].length;
  }
  return out + fix(text.slice(at));
}

/**
 * 명사만 붙인 압축 활동 이름 (2026-12-18 교사: 풀어서 쓴다). 결과에 그대로 나오면 다시 쓰게 한다.
 * 작은따옴표 안 학생 작품 제목은 정보·진로탐색에서 검사하지 않는다(주제선택 따옴표는 활동 이름이라 본다).
 */
export const COMPRESSED_NAMES: [string, RegExp][] = [
  ["관계 덕목 캘리그래피", /관계\s?덕목\s?캘리그래피/],
  ["감정 낱말 카드·퀴즈", /감정\s?낱말\s?(?:카드|퀴즈)/],
  ["감정 지도", /감정\s?지도/],
  ["뇌구조 그리기", /뇌\s?구조\s?그리기/],
  ["인생 그래프", /인생\s?그래프/],
  ["자가진단", /자가\s?진단/],
  ["집단지성 퀴즈", /집단\s?지성\s?퀴즈/],
  ["밸런스 게임", /밸런스\s?게임/],
  ["윈윈 게임", /윈윈\s?게임/],
  ["릴레이 그림", /릴레이\s?그림/],
  ["STREAMS", /STREAMS/i],
  ["MVP", /MVP/],
];

/** 같은 틀로 된 문장이 세 개 이상이고 글의 60% 이상이면 그 틀의 이름을 돌려준다 */
// 2026-12-18: 교사가 '[활동] + [한 것] + [역량]' 틀을 기본으로 정해 '~하며'·'역량으로 맺기' 반복은 더 잡지 않는다.
// 모든 문장을 '~ 활동에서/활동을 통해'로 여는 것만 잡는다 (2026-12-17 교사 지적).
const FRAMES: { name: string; re: RegExp }[] = [
  { name: "'~ 활동에서 / ~ 활동을 통해'로 여는", re: /활동(?:에서|을 통해|을 통하여|으로|에)(?=[\s,])/ },
];
function repeatedFrame(sentences: string[]): string | null {
  for (const f of FRAMES) {
    const n = sentences.filter((s) => f.re.test(s)).length;
    if (n >= 3 && n / sentences.length >= 0.6) return `${f.name} 문장이 ${n}개`;
  }
  return null;
}

/**
 * 한 문장 글자 수 상한 (이보다 길면 다시 쓰게 한다). 2026-12-18 교사: 한 문장 70자 안팎.
 * 프롬프트는 70자 안팎을 시키고, 검사는 조금 넉넉히 본다. 정보·진로탐색은 센서 이름·앱 이름처럼
 * 꼭 넣을 내용이 있어 더 넉넉히 둔다.
 */
export const SENTENCE_MAX = { strict: 80, loose: 100 } as const;

/**
 * 생성 문구의 문체 검사 결과 (빈 배열 = 통과). 걸리면 한 번 다시 만든다.
 * strict(주제선택, 2026-12-16 교사 2차 피드백): 한 문장 연결어미 2개 이상·90자 초과·
 * 'A와 B를 ~하는 활동'처럼 서로 다른 활동을 한 목적어로 묶은 꼴도 잡는다.
 * 작은따옴표 안은 정보·진로탐색이면 학생 작품 이름이라 1인칭·금지어 검사에서 뺀다. 주제선택은 활동 이름이라 본다.
 */
export function styleIssues(
  text: string,
  opts: { strict?: boolean; plain?: boolean; avoid?: string[]; noPeer?: boolean; appRef?: string; easyTerms?: boolean } = {},
): string[] {
  const issues: string[] = [];
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const endings = sentences.map((s) => {
    const words = s.replace(/[.!?]+$/, "").split(/\s+/);
    const last = words.at(-1) ?? "";
    return /^(?:가짐|됨|봄|보임)$/.test(last) && words.length > 1 ? `${words.at(-2)} ${last}` : last;
  });
  const seen = new Set<string>();
  for (const e of endings) {
    if (!e) continue;
    if (seen.has(e)) {
      issues.push(`끝맺음 '${e}'를 두 번 이상 썼다`);
      break;
    }
    seen.add(e);
  }
  // 연결어미: 낱말 끝 '~고 / ~며 / ~하여 / ~면서' (쉼표 허용).
  // 느슨한 기준(정보·진로탐색): 꾸밈말까지 세서 5개부터, 또는 SENTENCE_MAX.loose 초과.
  // 엄한 기준(주제선택): '알아차리고 표현하는'처럼 뒤 낱말이 꾸밈꼴(~는/~은/~한/~할/~던)이면 세지 않고, 2개부터 또는 SENTENCE_MAX.strict 초과.
  const looseLinks = (s: string) => (s.match(/[가-힣](?:고|며|하여|면서),?(?=\s)/g) ?? []).length;
  const strictLinks = (s: string) =>
    (s.match(/[가-힣](?:고|며|하여|면서),?\s(?![가-힣]*(?:는|은|한|할|던)\s)/g) ?? []).length;
  const tooLong = opts.strict
    ? sentences.filter((s) => strictLinks(s) >= 2 || s.length > SENTENCE_MAX.strict)
    : sentences.filter((s) => looseLinks(s) >= 5 || s.length > SENTENCE_MAX.loose);
  if (tooLong.length > 0) {
    issues.push(
      opts.strict
        ? `문장이 길다(활동 하나, 연결어미 하나까지, 70자 안팎으로 나눠라): ${tooLong.map((s) => `「${s}」`).join(" ")}`
        : `문장이 길거나 연결어미(~하고, ~하며, ~하여)가 많아 나열식이 되었다(한 문장 70자 안팎으로 나눠라): ${tooLong.map((s) => `「${s}」`).join(" ")}`,
    );
  }
  // 서로 다른 활동을 'X와 Y를 세우는' 꼴로 한 덩어리로 묶었는지 (주제선택 활동 이름의 머리말로 본다)
  if (opts.strict) {
    const merged = sentences.filter((s) => mergesActivities(s));
    if (merged.length > 0) {
      issues.push(`서로 다른 활동을 'A와 B를 ~하는' 꼴로 묶었다. 활동마다 문장을 따로 써라: ${merged.map((s) => `「${s}」`).join(" ")}`);
    }
  }
  const body = opts.strict ? text : text.replace(QUOTED, "'작품'");
  const first = firstPersonIn(body);
  if (first) issues.push(`학생이 스스로 쓴 듯한 '${first}'를 썼다. 교사가 보고 쓰는 글이니 '자신의'로 바꾸거나 빼라`);
  if (sentences.some((s) => (s.match(/자신의(?=\s)/g) ?? []).length >= 2)) issues.push("한 문장에 '자신의'를 두 번 썼다");
  if ((body.match(/통(?:해|하여)(?![가-힣])/g) ?? []).length >= 2) issues.push("'~을 통해'를 두 번 이상 썼다");
  if ((body.match(/바탕으로/g) ?? []).length >= 2) issues.push("'~을 바탕으로'를 두 번 이상 썼다");
  const frame = repeatedFrame(sentences);
  if (frame) issues.push(`같은 틀을 되풀이했다(${frame}). 문장마다 여는 방식과 맺는 방식을 바꿔라`);
  // 생기부에는 부정적인 평가를 쓰지 않는다 (2026-12-18 교사: 하 학생도 노력·과정 중심으로)
  const negative = body.match(/부족|미흡|소극적|불성실|산만|아쉬[운웠움]|아쉽/g);
  if (negative) issues.push(`부정적인 말을 썼다(${[...new Set(negative)].join(", ")}). 노력과 과정 중심으로 바꿔라`);
  const compressed = COMPRESSED_NAMES.filter(([, re]) => re.test(body)).map(([w]) => w);
  if (compressed.length > 0) issues.push(`활동 이름을 명사 나열로 썼다(${compressed.join(", ")}). 무엇을 했는지 풀어 써라`);
  const aiWords = AI_WORDS.filter(([, re]) => re.test(body)).map(([w]) => w);
  if (aiWords.length > 0) issues.push(`쓰지 않을 말을 썼다: ${aiWords.join(", ")}`);
  if (/[\u2014\u2013]/.test(text)) issues.push("긴 대시를 썼다");
  // 친구 앱을 살펴보거나 평가한 문장 (진로탐색, 2026-12-18 교사: 공유까지만)
  if (opts.noPeer) {
    const peerSent = sentences.filter((s) => /(?:친구|동료|다른 학생|급우)[가-힣]*\s(?:\S+\s){0,4}?(?:앱|작품|결과물)[^.]*(?:평가|살펴|체험|감상|검토|의견을 남)|앱\s?(?:\d+|[가-힣]+\s?)개를?\s(?:[가-힣]+\s)?(?:평가|살펴|체험)/.test(s));
    if (peerSent.length > 0) issues.push(`친구 앱을 살펴보거나 평가한 문장은 쓰지 않는다: ${peerSent.map((s) => `「${s}」`).join(" ")}`);
  }
  // 어려운 영어·게임 용어 (진로탐색, 2026-12-20 교사)
  if (opts.easyTerms) {
    const terms = HAI_HARD_WORDS.filter(([, re]) => re.test(text)).map(([w]) => w);
    if (terms.length > 0) issues.push(`어려운 영어 낱말을 썼다: ${terms.join(", ")}`);
  }
  // 학생이 붙인 앱 이름을 그대로 썼는지 (진로탐색, 2026-12-18 교사)
  const kept = (opts.avoid ?? []).filter((a) => a.length >= 2 && text.includes(a));
  if (kept.length > 0) issues.push(`학생이 붙인 앱 이름(${kept.map((a) => `'${a}'`).join(", ")})을 그대로 썼다. 기능이 드러나는 일반 이름으로 바꿔 작은따옴표로 써라`);
  // 따옴표 앱 이름이 최종 앱(발표 소개말·대본)과 다른 앱인지 (진로탐색, 2026-12-19 교사)
  if (opts.appRef) {
    const named = [...text.matchAll(/'([^'\n]+)'/g)].map((m) => m[1]);
    if (named.length > 0 && !named.some((n) => sharesHaiTopic(n, opts.appRef as string))) {
      issues.push(`앱 이름(${named.map((n) => `'${n}'`).join(", ")})이 최종 앱(발표에서 소개한 앱)과 다르다. [최종 앱] 기준으로 써라`);
    }
  }
  // 쉬운 말(주제선택·진로탐색, 2026-12-18 교사 2차)
  if (opts.plain) {
    const like = body.match(LIKE_FILLER);
    if (like) issues.push(`'같은 ~' 군더더기를 썼다(${[...new Set(like)].join(", ")}). 내용만 바로 써라`);
    const hard = HARD_PHRASES.filter(([, re]) => re.test(body)).map(([w]) => w);
    const nominal = body.match(NOMINAL_OBJECT);
    if (nominal) issues.push(`찾기·조사 문장에 명사형 목적어를 썼다(${nominal[0]}). '~다는 사실을 배움', '~다는 것을 알게 됨', '~(으)ㄴ 사례를 찾아보며'처럼 풀어 써라`);
    // 2026-12-18 교사: '다르다는 사례'보다 '다른 사례', '손짓'보다 '손동작'
    if (/다르다는\s사례/.test(body)) issues.push("'다르다는 사례'를 썼다. '뜻이 다른 사례'처럼 꾸미는 꼴로 써라");
    if (/[가-힣]기\s(?:손?동작|몸짓)/.test(body)) issues.push("'~기 동작'을 썼다. '손을 흔드는 동작'처럼 '~하는 동작'으로 풀어 써라");
    if (/손\s?(?:가락\s?)?짓/.test(body)) issues.push("'손짓'을 썼다. '손동작'(몸 전체면 '몸짓')으로 바꿔라");
    // 2026-12-18 교사: '손글씨'는 촌스럽다, 늘 '캘리그래피'로
    if (/손글씨/.test(body)) issues.push("'손글씨'를 썼다. '캘리그래피'로 바꿔라");
    if (hard.length > 0) issues.push(`어려운 한자어 역량 표현을 썼다(${hard.join(", ")}). '시간을 가짐, 알게 됨, 해 봄'처럼 쉬운 말로 맺어라`);
  }
  return issues;
}

/**
 * 기재 요령 파일(MD)이 옛 내용이어도 늘 지키게 코드로 덧붙이는 문체 가드 (2026-12-11 교사 요청).
 * 번역투 금지 + 흔한 영어 외래어 그대로 쓰기.
 */
const STYLE_RULE =
  "[문체] 번역투('~ 제작을 계획함', '~에 대한 ~을 수행함', '~를 통해 ~을 진행함', '~하는 것을') 대신 동사를 살린 자연스러운 우리말로 쓴다. " +
  "리스트·코드·프로그램·디버깅·프롬프트·알고리즘·게임·블록 같은 흔한 영어 외래어는 우리말로 바꾸지 않는다. " +
  "피하기 게임 활동은 늘 '똥 피하기 게임'으로 쓴다. 마이크로비트는 '피지컬 컴퓨팅 보드'로 쓴다.\n" +
  COMMON_STYLE_RULE;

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
  /** "info-pa" 정보 수행평가 / "mt-domain" 주제선택 4영역 / "hai-stage" 진로탐색 단계 형식을 덧붙인다 */
  format?: "info-pa" | "mt-domain" | "hai-stage",
): string {
  const formatRule =
    format === "info-pa" ? INFO_FORMAT_RULE : format === "mt-domain" ? MT_FORMAT_RULE : format === "hai-stage" ? HAI_FORMAT_RULE : "";
  const plainRule = format === "mt-domain" || format === "hai-stage" ? PLAIN_RULE : "";
  const rulesBlock = guidelines && guidelines.trim() ? guidelines.trim() : FALLBACK_RULES;
  return [
    `다음은 ${subjectLabel} 수업에서 한 학생의 활동 기록이다.`,
    "아래 [기재 요령]을 반드시 지켜, 학교생활기록부 세부능력 및 특기사항 문구를 작성해라.",
    "",
    "[기재 요령]",
    rulesBlock,
    "",
    STYLE_RULE,
    ...(formatRule ? ["", formatRule] : []),
    ...(plainRule ? ["", plainRule] : []),
    ...(sensitive ? ["", `[주의] ${SENSITIVE_RULE}`] : []),
    "",
    "[활동 기록]",
    summary,
    "",
    'JSON만 출력: {"comment":"..."}',
  ].join("\n");
}

/**
 * 줄바꿈·연속 공백을 한 칸으로 모으고, 상한(기본 200자)을 넘으면 마지막 '함'/문장부호 경계에서 자른다.
 * '나의'는 '자신의'로 바꾼다(안전망). 작은따옴표 안은 학생 작품 이름일 수 있어 그대로 두고,
 * 주제선택(fixQuoted)만 활동 이름이므로 함께 바꾼다.
 */
export function capComment(text: string, max = 200, opts: { fixQuoted?: boolean } = {}): string {
  // 생기부 문구는 줄바꿈 없이 문장 사이를 띄어쓰기 한 칸으로 잇는다.
  const t = observerView(quoteProjectTopic(fixActivityNames(text.replace(/\s+/g, " ").trim())), !opts.fixQuoted);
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

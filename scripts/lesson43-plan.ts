/**
 * 43차 「2학기 활동 돌아보기」 계획 (정보 마지막 전 시간, 12/24 1-3·1-4, 12/28 1-1·1-2).
 * 12/24 교사 결정: 43차는 대기 → 2학기 활동 돌아보기 두 단계만. 마음·설문·후기는 44차(lesson44-plan.ts)로.
 * DB 를 건드리지 않는 내용만 둔다 - seed-lesson43.ts 가 등록하고, open-info-43.ts 가 수업을 연다.
 *
 * 흐름 (35분 수업, 실제 약 30분, 휴대폰, 12/24 교사 공지): 대기(마음 체크인) 2분 → ① 2학기 활동 돌아보기 8분
 *   (옛 흐름) → ② 내 마음 돌아보기 5분 → ③ 수업 설문 8분 → ④ 2학기 후기 5분
 * 30분에 맞춰 쓰기 칸을 줄였다: 「가장 많이 자란 점」 칸 뺌, 후기 1문항.
 * 12/24 교사: 돌아보기는 묶음마다 한 단계(교사가 넘기며 멘트), 「기억에 남는 활동 1~2개」 칸은 설문과 겹쳐 뺌.
 *
 * 돌아보기·마음일기는 본인 것만 (portfolioScope "regular", lib/portfolio-scope.ts).
 *  - 돌아보기: 아래 10개 묶음의 활동 답만. 코드·게임 HTML 칸, 통과 기록, 반대항전 점수는 넣지 않는다
 *  - 마음일기: 체크인을 묶음별로 모아 그래프. AI 총평에는 기분 이름·숫자·묶음 번호만 간다
 */
import type { LessonPhase, LessonPlan, PhaseContent, WorksheetQuestion } from "../src/lib/types.ts";

export const LESSON_NO_43 = 43;
export const ACTIVITY_ID_43 = "info-wrap-2026";

/** 돌아보기 묶음 (같은 이름은 한 묶음). 순서가 마음 그래프 번호다 */
export const SECTIONS_43 = [
  { activityId: "future-2040", heading: "미래 그리기", subhead: "8월: 2040년 세상을 그림으로" },
  { activityId: "future-job", heading: "미래 직업", subhead: "8월: 사라질 직업, 생겨날 직업" },
  { activityId: "career-plan", heading: "디지털 시민 리포트", subhead: "8~9월: 내 직업 분해하기, 진로 기사 쓰기" },
  { activityId: "digital-ethics", heading: "디지털 윤리", subhead: "9월: 개인정보, 사이버 윤리 사례 분석" },
  { activityId: "block-diagnostic", heading: "블록 코딩 진단", subhead: "9월: 블록 코딩 미로" },
  { activityId: "python-intro", heading: "파이썬 입문", subhead: "9월: 터틀로 그리기" },
  { activityId: "python-dodge-game", heading: "파이썬 똥피하기", subhead: "10월: 똥피하기 게임 만들기, 바이브 코딩" },
  { activityId: "microbit-makecode", heading: "마이크로비트·수행평가", subhead: "10~12월: LED, 만보기, 주사위, 피지컬 컴퓨팅 프로젝트" },
  { activityId: "game-upgrade", heading: "게임 업그레이드·반대항전", subhead: "12월: 게임 업그레이드, 1차 반대항전" },
  { activityId: "game-explore", heading: "게임 투표·2차 반대항전", subhead: "12월: 친구 게임 해 보기, 투표, 2차 반대항전" },
  { activityId: "game-contest2", heading: "게임 투표·2차 반대항전", subhead: "12월: 친구 게임 해 보기, 투표, 2차 반대항전" },
];

/**
 * 묶음 요약 카드 (12/24 교사: 휑하지 않게, 무엇을 왜 했고 뭘 배웠는지 짧게). 차시 계획·문항을 읽고 썼다.
 * 묶음 단계 맨 위, 내 기록보다 먼저 뜬다. 데이터라 배포 없이 고칠 수 있다.
 */
export const SUMMARIES_43: Record<string, { when: string; purpose: string; learned: string }> = {
  "미래 그리기": {
    when: "2~3차시 · 8월 12일~21일",
    purpose: "2040년 세상을 상상하며 기술이 우리 생활을 어떻게 바꿀지 생각해 보려고",
    learned: "미래 기술의 이름과 특성, 지금 실제로 쓰이는 곳 찾기, 생각을 그림으로 나타내기",
  },
  "미래 직업": {
    when: "4차시 · 8월 20일~26일",
    purpose: "인공지능 시대에 직업이 어떻게 바뀔지 보고 내 진로를 생각해 보려고",
    learned: "사라질 직업과 생겨날 직업, 그렇게 생각한 까닭 대기, AI 추천 직업과 내 꿈 견주기",
  },
  "디지털 시민 리포트": {
    when: "5~8차시 · 8월 24일~9월 4일 · 수행평가",
    purpose: "내 희망 직업을 쪼개 보고, 인공지능이 바꿀 미래를 신문 기사로 써 보려고",
    learned: "직업을 하는 일로 나누기, 근거를 들어 예측하기, 캔바로 그림 만들기, 기사 쓰고 고쳐 내기",
  },
  "디지털 윤리": {
    when: "9~11차시 · 9월 3일~14일",
    purpose: "온라인에서 나와 친구를 지키는 방법을 알아보려고",
    learned: "개인정보의 범위와 지키는 법, 스마트폰 사용 습관 점검, 사이버 폭력의 원인·대처·예방",
  },
  "블록 코딩 진단": {
    when: "12~13차시 · 9월 14일~18일",
    purpose: "본격적인 코딩 전에 내 실력을 확인하고 블록 코딩을 복습하려고",
    learned: "순서대로, 반복, 조건으로 미로 풀기, 막히면 고쳐서 다시 해 보기",
  },
  "파이썬 입문": {
    when: "14~16차시 · 9월 18일~10월 2일",
    purpose: "글자로 쓰는 프로그래밍 언어, 파이썬과 처음 만나려고",
    learned: "프로그래밍 언어가 하는 일, 터틀로 무대·펜·좌표 다루기, 네모와 삼각형 그리기",
  },
  "파이썬 똥피하기": {
    when: "17~22차시 · 10월 6일~21일",
    purpose: "게임 하나를 기능별로 나눠 직접 코드로 만들어 보려고",
    learned: "게임 분석과 설계, 충돌 처리, 리스트, 몫(//)과 나머지(%), 버그 고치기, 바이브 코딩",
  },
  "마이크로비트·수행평가": {
    when: "23~35차시 · 10월 21일~12월 3일 · 수행평가",
    purpose: "실제 기기를 코드로 움직여 보고, 생활 속 불편을 해결하는 장치를 만들려고",
    learned: "피지컬 컴퓨팅, LED·버튼·흔들기, 무작위와 조건, 문제 정의부터 알고리즘·구현·실물 테스트까지",
  },
  "게임 업그레이드·반대항전": {
    when: "36~40차시 · 12월 4일~18일",
    purpose: "선생님 게임을 기획해 바이브 코딩으로 업그레이드하고 친구들과 겨뤄 보려고",
    learned: "화면·기능 기획, AI에게 정확하게 부탁하기, 피드백 받고 고치기, 우리 반 대표 게임 뽑기",
  },
  "게임 투표·2차 반대항전": {
    when: "41~42차시 · 12월 21일~23일",
    purpose: "친구들이 만든 게임을 해 보고 좋은 점을 찾아 함께 즐기려고",
    learned: "다른 사람 작품을 해 보고 평가하기, 투표로 함께 정하기, 반 친구들과 힘을 모아 기록 도전",
  },
};

/** 묶음 이름 10개 (고르기 칸에 쓴다) */
export const UNIT_NAMES_43 = [...new Set(SECTIONS_43.map((s) => s.heading))];

/** 43차·44차가 함께 쓰는 문항. 43차는 돌아보기(wrapmap), 44차는 마음·설문(mooddiary·build) */
export const WORKSHEET_ALL: WorksheetQuestion[] = [
  // ① 2학기 활동 돌아보기 (위에 내 기록이 뜬다)
  {
    key: "wr43_best3",
    phase: "wrapmap",
    label: "기억에 남는 활동 1~2개",
    hint: "위에서 내 기록을 펼쳐 보고 골라요.\n그때 한 것과 기억에 남는 까닭을 짧게 적어요.",
    kind: "rows",
    maxRows: 2,
    rowColumns: [
      { key: "activity", label: "활동", emojis: UNIT_NAMES_43 },
      { key: "did", label: "그때 한 것", placeholder: "예) 똥피하기에 점수를 넣었다" },
      { key: "why", label: "기억에 남는 까닭", placeholder: "예) 처음으로 끝까지 만들었다" },
    ],
    maxLength: 1000,
  },
  // ② 내 마음 돌아보기 (위에 마음일기 리포트가 뜬다)
  {
    key: "wr43_mood",
    phase: "mooddiary",
    label: "마음이 가장 좋았던(또는 힘들었던) 수업과 그 까닭",
    hint: "위 그래프를 보고 적어요. 선생님만 봐요.\n예) 반대항전 때 가장 신났다. 우리 반이 함께 응원해서.",
    kind: "text",
    maxLength: 200,
  },
  // ③ 수업 설문 (선생님만 본다)
  {
    key: "_wr43_survey_intro",
    phase: "build",
    label: "정보 수업 설문",
    hint: "2학기 동안의 정보 수업에 솔직한 생각을 들려주세요.\n이름이 붙은 채로 선생님만 봐요. 친구에게는 안 보여요.\n후배들 수업을 더 좋게 만드는 데 써요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "wr43_overall",
    phase: "build",
    label: "정보 수업은 전체적으로 어땠나요?",
    hint: "",
    kind: "choice",
    choices: ["아주 좋았어요", "좋았어요", "보통이에요", "조금 아쉬웠어요", "많이 아쉬웠어요"],
    maxLength: 40,
  },
  {
    key: "wr43_confidence",
    phase: "build",
    label: "코딩(파이썬·마이크로비트)에 자신감이 생겼나요?",
    hint: "",
    kind: "choice",
    choices: ["많이 생겼어요", "조금 생겼어요", "잘 모르겠어요", "별로 안 생겼어요"],
    maxLength: 40,
  },
  {
    key: "wr43_level",
    phase: "build",
    label: "수업 난이도는 어땠나요?",
    hint: "",
    kind: "choice",
    choices: ["쉬웠어요", "적당했어요", "어려웠어요"],
    maxLength: 40,
  },
  {
    key: "wr43_fun",
    phase: "build",
    label: "재미있었거나 도움이 된 활동을 모두 골라요",
    hint: "여러 개 골라도 돼요.",
    kind: "multi",
    choices: UNIT_NAMES_43,
    maxLength: 400,
  },
  {
    key: "wr43_good",
    phase: "build",
    label: "좋았던 점 한 가지",
    hint: "예) 내가 만든 게임을 친구들이 해 봐서 뿌듯했다.",
    kind: "text",
    maxLength: 150,
  },
  {
    key: "wr43_wish",
    phase: "build",
    label: "바라는 점이나 바꿨으면 하는 점",
    hint: "후배들 수업에 반영할게요. 없으면 '없음'이라고 써도 돼요.",
    kind: "text",
    maxLength: 150,
  },
];

/** 43차 활동 설문 (12/24 교사: 활동 설문은 43차에서, 마지막 시간은 마음 쪽만). 선생님만 본다 */
export const ACTIVITY_SURVEY_43: WorksheetQuestion[] = [
  {
    key: "_sv43_intro",
    phase: "build",
    label: "2학기 정보 수업 활동 설문",
    hint: "2학기 동안 한 활동에 솔직한 생각을 들려주세요.\n이름이 붙은 채로 선생님만 봐요. 친구에게는 안 보여요.\n후배들 수업을 더 좋게 만드는 데 써요.",
    kind: "note",
    maxLength: 0,
  },
  { key: "sv43_memory", phase: "build", label: "가장 기억에 남는 활동", hint: "하나를 골라요.", kind: "choice", choices: UNIT_NAMES_43, maxLength: 60 },
  { key: "sv43_memory_why", phase: "build", label: "↳ 기억에 남는 까닭", hint: "예) 처음으로 내 게임을 끝까지 만들었다.", kind: "text", maxLength: 200 },
  { key: "sv43_good", phase: "build", label: "좋았던 활동 (여러 개 골라도 돼요)", hint: "", kind: "multi", choices: UNIT_NAMES_43, maxLength: 400 },
  { key: "sv43_good_why", phase: "build", label: "↳ 좋았던 까닭", hint: "예) 친구들이 내 게임을 해 봐서 뿌듯했다.", kind: "text", maxLength: 200 },
  { key: "sv43_fix", phase: "build", label: "보완이 필요한 활동", hint: "하나를 골라요.", kind: "choice", choices: UNIT_NAMES_43, maxLength: 60 },
  { key: "sv43_fix_how", phase: "build", label: "↳ 어떻게 바꾸면 좋을까요?", hint: "예) 설명을 줄이고 만드는 시간을 늘렸으면 좋겠다.", kind: "text", maxLength: 200 },
  { key: "sv43_etc", phase: "build", label: "기타 건의사항", hint: "없으면 '없음'이라고 써도 돼요.", kind: "text", maxLength: 300 },
];

/** 43차(12/24 교사): 활동 설문만. 「기억에 남는 활동 1~2개」 칸은 설문과 겹쳐 뺐다 (12/24 교사) */
export const WORKSHEET_43 = [...ACTIVITY_SURVEY_43];

/**
 * 돌아보기를 묶음마다 한 단계로 (12/24 교사: 단계를 넘기며 멘트를 친다).
 * 첫 묶음은 wrapmap 을 그대로 쓴다 - 이미 wrapmap 에 있는 반의 화면이 안 깨진다.
 */
const STEP_PHASES_43: LessonPhase[] = ["wrapmap", "wrapmap2", "wrapmap3", "wrapmap4", "wrapmap5", "wrapmap6", "wrapmap7", "wrapmap8", "wrapmap9", "wrapmap10"];
export const PORTFOLIO_STEPS_43: Partial<Record<LessonPhase, string>> = Object.fromEntries(
  UNIT_NAMES_43.map((heading, i) => [STEP_PHASES_43[i], heading]),
);

const empty = (): PhaseContent => ({ heading: "", body: "", url: "" });

export const PLAN_43: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO_43,
  title: "2학기 활동 돌아보기",
  moodCheckEnabled: true,
  hideDoneButton: true,
  // 대기 화면은 마음 체크인만 (12/16부터 타자 링크 없음)
  game: empty(),
  gameExplainer: empty(),
  // 12/24 교사: 오늘은 돌아보기만 하고 끝낸다 (자유시간·보상 게임 없음)
  rewardGame: undefined,
  progress: empty(),
  assessment: empty(),
  video: empty(),
  reflectionQuestions: [],
  reflectionPublic: false,
  focusExempt: [],
  // 단계 이름은 묶음 이름 그대로 (번호 없이)
  phaseLabels: { ...PORTFOLIO_STEPS_43, build: "활동 설문" },
  phaseOrder: ["waiting", ...STEP_PHASES_43.slice(0, UNIT_NAMES_43.length), "build"],
  freeNavigation: false,
  activity: {
    activityId: ACTIVITY_ID_43,
    places: [],
    year: 2026,
    worksheet: WORKSHEET_43,
    galleryEnabled: false,
    galleryAnswerKeys: [],
    sourcesEnabled: false,
    portfolio: true,
    portfolioScope: "regular",
    portfolioSections: SECTIONS_43.map((s) => ({ ...s, summary: SUMMARIES_43[s.heading] })),
    portfolioSteps: PORTFOLIO_STEPS_43,
    moodReport: true,
  },
};

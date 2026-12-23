/**
 * 43차 「1년 돌아보기와 수업 설문」 계획 (정보 마지막 전 시간, 12/24 1-3·1-4, 12/28 1-1·1-2).
 * DB 를 건드리지 않는 내용만 둔다 - seed-lesson43.ts 가 등록하고, open-info-43.ts 가 수업을 연다.
 *
 * 흐름 (45분, 휴대폰): 대기(마음 체크인) → ① 1년 활동 돌아보기 13분 → ② 내 마음 돌아보기 8분
 *   → ③ 수업 설문 10분 → ④ 1년 후기 8분 → UNO (성찰 제출만으로 열린다)
 *
 * 돌아보기·마음일기는 본인 것만 (portfolioScope "regular", lib/portfolio-scope.ts).
 *  - 돌아보기: 아래 10개 묶음의 활동 답만. 코드·게임 HTML 칸, 통과 기록, 반대항전 점수는 넣지 않는다
 *  - 마음일기: 체크인을 묶음별로 모아 그래프. AI 총평에는 기분 이름·숫자·묶음 번호만 간다
 */
import type { LessonPlan, PhaseContent, WorksheetQuestion } from "../src/lib/types.ts";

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

/** 묶음 이름 10개 (고르기 칸에 쓴다) */
export const UNIT_NAMES_43 = [...new Set(SECTIONS_43.map((s) => s.heading))];

export const WORKSHEET_43: WorksheetQuestion[] = [
  // ① 1년 활동 돌아보기 (위에 내 기록이 뜬다)
  {
    key: "wr43_best3",
    phase: "wrapmap",
    label: "기억에 남는 활동 3개",
    hint: "위에서 내 기록을 펼쳐 보고 골라요.\n그때 한 것과 기억에 남는 까닭을 짧게 적어요.",
    kind: "rows",
    maxRows: 3,
    rowColumns: [
      { key: "activity", label: "활동", emojis: UNIT_NAMES_43 },
      { key: "did", label: "그때 한 것", placeholder: "예) 똥피하기에 점수를 넣었다" },
      { key: "why", label: "기억에 남는 까닭", placeholder: "예) 처음으로 끝까지 만들었다" },
    ],
    maxLength: 1500,
  },
  {
    key: "wr43_grow",
    phase: "wrapmap",
    label: "1년 동안 내가 가장 많이 자란 점",
    hint: "예) 코드가 틀려도 포기하지 않고 고쳐 보게 됐다.",
    kind: "text",
    maxLength: 200,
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
    hint: "1년 동안의 정보 수업에 솔직한 생각을 들려주세요.\n이름이 붙은 채로 선생님만 봐요. 친구에게는 안 보여요.\n후배들 수업을 더 좋게 만드는 데 써요.",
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

const empty = (): PhaseContent => ({ heading: "", body: "", url: "" });

export const PLAN_43: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO_43,
  title: "1년 돌아보기와 수업 설문",
  moodCheckEnabled: true,
  hideDoneButton: true,
  // 대기 화면은 마음 체크인만 (12/16부터 타자 링크 없음)
  game: empty(),
  gameExplainer: empty(),
  // 정보 표준: 게임은 성찰 보상. 지금까지처럼 UNO, 성찰 제출만으로 열린다
  rewardGame: {
    heading: "1년 동안 수고했어요! 🃏",
    body: "후기를 냈으면 잠깐 UNO 로 쉬어요. 선생님이 부르면 돌아오세요.",
    url: "https://uno-game-gilt.vercel.app/",
    requires: [],
  },
  progress: empty(),
  assessment: empty(),
  video: empty(),
  reflectionQuestions: [
    "정보 수업을 하며 새로 알게 되었거나 달라진 나는 어떤 모습인가요?",
    "2학년이 될 나에게 한마디를 남겨 주세요.",
  ],
  reflectionPublic: false,
  focusExempt: [],
  phaseLabels: {
    wrapmap: "① 1년 활동 돌아보기",
    mooddiary: "② 내 마음 돌아보기",
    build: "③ 수업 설문",
    reflection: "④ 1년 후기",
  },
  phaseOrder: ["waiting", "wrapmap", "mooddiary", "build", "reflection"],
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
    portfolioSections: SECTIONS_43,
    moodReport: true,
  },
};

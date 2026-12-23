/**
 * 44차 「내 마음 돌아보기」 계획 (정보 마지막 수업). 12/24 교사: 마지막 시간은 활동 말고 마음 쪽으로만.
 * 12/29 2교시 1-2 · 4교시 1-4, 12/30 5교시 1-1 · 6교시 1-3. 35분 수업(실제 약 30분), 휴대폰.
 *
 * 흐름: 대기(마음 체크인) 2분 → 내 마음 돌아보기 15분 (리포트 + 글 + 마음·분위기 두 문항) → 마음 후기 8분 → UNO
 *  - 활동 설문은 43차에서 받는다. 여기 설문은 마음·수업 분위기 두 문항뿐
 *  - 마음일기: 본인 체크인만 수업 묶음별로 (portfolioScope "regular", lib/portfolio-scope.ts).
 *    AI 총평에는 기분 이름·숫자·묶음 번호만 간다 (학번·이름·이유는 안 보냄)
 *  - 보상 게임: 정보 표준(게임 = 성찰 보상), 30~35차처럼 UNO. 후기 제출만으로 열린다
 */
import type { LessonPlan, PhaseContent, WorksheetQuestion } from "../src/lib/types.ts";
import { SECTIONS_43, WORKSHEET_ALL } from "./lesson43-plan.ts";

export const LESSON_NO_44 = 44;
export const ACTIVITY_ID_44 = "info-wrap-2026-final";

/** 마음 그래프 묶음: 43차 묶음 + 43차 돌아보기 수업. 지금 수업은 맨 끝 「오늘」 */
export const MOOD_SECTIONS_44 = [
  ...SECTIONS_43,
  { activityId: "info-wrap-2026", heading: "2학기 활동 돌아보기", subhead: "12월: 내 산출물 돌아보기" },
];

export const WORKSHEET_44: WorksheetQuestion[] = [
  // 위에 마음일기 리포트(그래프 + AI 총평)가 뜬다
  ...WORKSHEET_ALL.filter((q) => q.phase === "mooddiary"),
  {
    key: "wr44_class_mood",
    phase: "mooddiary",
    label: "정보 시간에 내 마음은 대체로 어땠나요?",
    hint: "선생님만 봐요.",
    kind: "choice",
    choices: ["즐거웠어요", "편안했어요", "보통이었어요", "긴장되거나 불안했어요", "지루하거나 힘들었어요"],
    maxLength: 40,
  },
  {
    key: "wr44_safe",
    phase: "mooddiary",
    label: "정보 수업 분위기는 내 생각을 말하거나 물어보기 편했나요?",
    hint: "",
    kind: "choice",
    choices: ["아주 편했어요", "편했어요", "보통이에요", "조금 불편했어요", "많이 불편했어요"],
    maxLength: 40,
  },
];

const empty = (): PhaseContent => ({ heading: "", body: "", url: "" });

export const PLAN_44: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO_44,
  title: "내 마음 돌아보기",
  moodCheckEnabled: true,
  hideDoneButton: true,
  // 대기 화면은 마음 체크인만
  game: empty(),
  gameExplainer: empty(),
  rewardGame: {
    heading: "2학기 동안 수고했어요! 🃏",
    body: "후기를 냈으면 잠깐 UNO 로 쉬어요. 선생님이 부르면 돌아오세요.",
    url: "https://uno-game-gilt.vercel.app/",
    requires: [],
  },
  progress: empty(),
  assessment: empty(),
  video: empty(),
  reflectionQuestions: ["2학기 정보 시간의 내 마음을 돌아보니 어떤가요? 앞으로의 나에게 해 주고 싶은 말도 적어 주세요."],
  reflectionPublic: false,
  focusExempt: [],
  phaseLabels: {
    mooddiary: "내 마음 돌아보기",
    reflection: "마음 후기",
  },
  phaseOrder: ["waiting", "mooddiary", "reflection"],
  freeNavigation: false,
  activity: {
    activityId: ACTIVITY_ID_44,
    places: [],
    year: 2026,
    worksheet: WORKSHEET_44,
    galleryEnabled: false,
    galleryAnswerKeys: [],
    sourcesEnabled: false,
    portfolio: false,
    portfolioScope: "regular",
    portfolioSections: MOOD_SECTIONS_44,
    moodReport: true,
  },
};

/**
 * 44차 「나의 정보 일기」 (1-1·1-2 마지막 수업: 1-2 12/29 2교시, 1-1 12/30 5교시. 1-3·1-4 는 영화라 그대로).
 * 1-1·1-2 는 12/28 에 43차 활동 돌아보기를 하고, 마지막 차시에 이 마음 돌아보기를 한다 (12/27 교사).
 * 교사: 그동안 모은 마음과 성찰이 헛수고가 아니었다는 걸 보여 주고 싶다. 말랑말랑, 몽글몽글하게 마무리.
 * 수업 목표(사회정서): 자기 인식 > 자기 표현 > 공감, 그리고 쏟아내며 조금 치유되기. 10~15분, 나머지 자습.
 *
 * 흐름: 대기 > 나의 정보 일기(나를 알아요 · 나를 표현했어요 · 친구의 마음도 보여요) + 맨 아래 정보 수업 마지막 한마디.
 * 활동 설문은 받지 않는다 (12/27 교사: 마지막 전 차시는 활동보다 내 마음).
 * 일기는 본인 것만 (lib/info-diary.ts). 우리 반 마음은 라벨 집계 숫자만, 5명 미만 칸은 숨김.
 * AI 총평은 마음일기와 같은 길(라벨·숫자만). 성찰·이유·마지막 한마디는 AI 로 보내지 않는다.
 * 마지막 한마디는 위기 표현이면 교사 알림만 간다 (reflection 라우트).
 * DB 를 건드리지 않는 내용만 둔다 - 반영은 seed-lesson43d.ts.
 */
import type { LessonPlan } from "../src/lib/types.ts";
import { PLAN_43 } from "./lesson43-plan.ts";

/** 선생님이 보내는 편지 초안 (3줄 이내). 교사가 고치면 이 값만 바꿔 다시 반영한다 */
export const TEACHER_LETTER_43D = [
  "2학기 동안 정보 시간마다 네 마음을 들여다보고 솔직하게 꺼내 줘서 고마워요.",
  "기쁜 날도 힘든 날도 모두 소중한 너였고, 친구의 마음을 헤아려 준 순간들도 다 기억할게요.",
  "어떤 마음이든 괜찮아요. 언제나 응원할게요. - 정보 선생님",
].join("\n");

export const PLAN_43D: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  ...PLAN_43,
  moodCheckEnabled: false, // 마지막 수업은 기분 체크 없이 (12/29 교사)
  lessonNo: 44,
  title: "나의 정보 일기",
  phaseLabels: { mooddiary: "나의 정보 일기", reflection: "정보 수업 마지막 한마디" },
  phaseOrder: ["waiting", "mooddiary"], // 마지막 한마디는 일기 맨 아래에 (12/29 교사)
  // 모두 짧은 칸, 쓰고 싶은 칸만 (자기 표현 · 공감 · 치유)
  reflectionQuestions: [
    "지금 내 마음 한마디",
    "우리 반 친구들에게, 또는 선생님께 하고 싶은 말",
    "2학년이 될 나에게 다독여 주는 말",
  ],
  reflectionPublic: false,
  activity: {
    ...PLAN_43.activity!,
    worksheet: [],
    portfolio: false,
    portfolioSteps: undefined,
    moodReport: true,
    infoDiary: true,
    teacherLetter: TEACHER_LETTER_43D,
  },
};

/**
 * 이 계획을 쓰는 수업: 1-2 12/29 2교시, 1-1 12/30 5교시, 1-4 12/29 4교시, 1-3 12/30 6교시
 * (1-3·1-4 는 영화 대신 일기로, 12/27 교사). 12/28 43차 세션에는 쓰지 않는다
 */
export const SESSIONS_43D = ["2026-12-29__2__2", "2026-12-30__5__1", "2026-12-29__4__4", "2026-12-30__6__3"];

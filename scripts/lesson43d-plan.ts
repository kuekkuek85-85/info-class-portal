/**
 * 43차 B 「나의 정보 일기」 (12/28 1-1·1-2, 마지막 전 시간. 교사: 10~15분 수업, 나머지 자습).
 * 교사: 그동안 모은 마음과 성찰이 헛수고가 아니었다는 걸 보여 주고 싶다. 일기처럼, 게임 요소 조금.
 *
 * 흐름: 대기(마음 체크인) > 나의 정보 일기 > 활동 설문. 43차 활동 묶음 10단계는 이 두 반에서 뺀다.
 * 일기는 본인 것만 (lib/info-diary.ts, /api/student/info-diary). 우리 반 마음은 라벨 집계 숫자만, 5명 미만 칸은 숨김.
 * AI 총평은 마음일기와 같은 길(라벨·숫자·묶음 번호만). 성찰 글·마음 이유는 AI 로 보내지 않는다.
 * DB 를 건드리지 않는 내용만 둔다 - apply 는 seed-lesson43d.ts.
 */
import type { LessonPlan } from "../src/lib/types.ts";
import { ACTIVITY_SURVEY_43, PLAN_43 } from "./lesson43-plan.ts";

export const PLAN_43D: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  ...PLAN_43,
  title: "나의 정보 일기",
  phaseLabels: { mooddiary: "나의 정보 일기", build: "활동 설문" },
  phaseOrder: ["waiting", "mooddiary", "build"],
  activity: {
    ...PLAN_43.activity!,
    worksheet: [...ACTIVITY_SURVEY_43],
    portfolio: false,
    portfolioSteps: undefined,
    moodReport: true,
    infoDiary: true,
  },
};

/** 이 계획을 쓰는 수업 (12/28) */
export const SESSIONS_43D = ["2026-12-28__2__1", "2026-12-28__6__2"];

/**
 * 38차 반별 단계 구성 (12/11 교사 재결정). open-info-1211.ts 와 seed-lesson38.ts --force 가 같이 읽는다.
 *
 * 기본(1-3, 1-2 한 시간): 대기 → ① 우리반 대표 게임하기 → ② 다른반 대표 게임하기(대표는 내 게임 고치기 먼저) → ③ 마무리
 * 1-1 4교시: 대기 → ① (성찰·마무리 없이 끝. 쉬는 시간에 교사가 승인)
 * 1-1 5교시: 대기 → ② → ③ 마무리 (12/11 피드백 12: 고친 게임 다시 해 보기 뺌)
 * 세션에는 strictPhaseOrder 를 켜서 교사 단추가 이 단계(+마침)만 뜨게 한다.
 */

import type { LessonPhase } from "../src/lib/types.ts";

export interface Variant {
  phaseOrder: LessonPhase[];
  phaseLabels: Partial<Record<LessonPhase, string>>;
  /** 마무리 성찰 문항을 싣지 않는다 (1-1 4교시) */
  noReflection?: boolean;
  /** 대기 화면 맨 위 링크 카드 (game.topLinks, 1-1 4교시 설문조사) */
  topLinks?: { heading: string; body?: string; label: string; url: string }[];
}

const TEST = "① 우리반 대표 게임하기";
const ROLES = "② 다른반 대표 게임하기";

export const DEFAULT_38: Variant = {
  phaseOrder: ["waiting", "gallery", "build", "reflection"],
  phaseLabels: { gallery: TEST, build: ROLES, reflection: "③ 마무리" },
};

/** 세션 문서 ID 끝(교시__반)으로 고른다 */
export const VARIANTS_38: Record<string, Variant> = {
  // 피드백 12(12/11 교사): 4교시는 성찰 없이 ① 만
  "4__1": {
    phaseOrder: ["waiting", "gallery"],
    phaseLabels: { gallery: TEST },
    noReflection: true,
    // 피드백 14(12/11): 마음 체크인 뒤 대기 화면 맨 위에 설문조사 링크
    topLinks: [
      {
        heading: "설문조사 먼저 해요",
        body: "아래 단추로 새 탭에서 설문을 하고 이 탭으로 돌아와요.\n수업이 시작되면 이 화면은 저절로 넘어가요.",
        label: "설문조사 하러 가기",
        url: "https://platform.metrix.co.kr/link5_2",
      },
    ],
  },
  // 피드백 12: 5교시는 ② (1-3·1-2 와 같은 역할별) → ③ 마무리. 고친 게임 다시 해 보기는 뺌
  "5__1": {
    phaseOrder: ["waiting", "build", "reflection"],
    phaseLabels: { build: ROLES, reflection: "③ 마무리" },
  },
};

export function variantFor(sessionId: string): Variant {
  const tail = sessionId.split("__").slice(1).join("__");
  return VARIANTS_38[tail] ?? DEFAULT_38;
}

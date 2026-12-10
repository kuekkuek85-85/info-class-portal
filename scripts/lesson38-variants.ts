/**
 * 38차 반별 단계 구성 (12/11 교사 재결정). open-info-1211.ts 와 seed-lesson38.ts --force 가 같이 읽는다.
 *
 * 기본(1-3, 1-2 한 시간): 대기 → ① 우리 반 후보 게임 시험하기 → ② 고치기 / 다른 반 게임 도전 → ③ 마무리
 * 1-1 4교시: 대기 → ① (마무리 없이 끝. 쉬는 시간에 교사가 승인)
 * 1-1 5교시: 대기 → ② → ③ 고친 게임 다시 해 보기(우리 반 「고쳐짐」) → ④ 마무리
 */

import type { LessonPhase } from "../src/lib/types.ts";

export interface Variant {
  phaseOrder: LessonPhase[];
  phaseLabels: Partial<Record<LessonPhase, string>>;
}

const TEST = "① 우리 반 후보 게임 시험하기";
const ROLES = "② 고치기 / 다른 반 게임 도전";

export const DEFAULT_38: Variant = {
  phaseOrder: ["waiting", "gallery", "build", "reflection"],
  phaseLabels: { gallery: TEST, build: ROLES, reflection: "③ 마무리" },
};

/** 세션 문서 ID 끝(교시__반)으로 고른다 */
export const VARIANTS_38: Record<string, Variant> = {
  "4__1": {
    phaseOrder: ["waiting", "gallery"],
    phaseLabels: { gallery: TEST },
  },
  "5__1": {
    phaseOrder: ["waiting", "build", "grill", "reflection"],
    phaseLabels: { build: ROLES, grill: "③ 고친 게임 다시 해 보기", reflection: "④ 마무리" },
  },
};

export function variantFor(sessionId: string): Variant {
  const tail = sessionId.split("__").slice(1).join("__");
  return VARIANTS_38[tail] ?? DEFAULT_38;
}

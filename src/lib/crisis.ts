/**
 * 위기 표현 검사 (순수 함수). 규칙과 까닭은 emotion-lens.ts 주석에 있다.
 * emotion-lens 는 server-only 라 node 스크립트(요정 카드 생성)가 쓰도록 여기로 뺐다.
 */
const CRISIS_PATTERNS: readonly RegExp[] = [
  /죽고\s*싶/,
  /죽어\s*버리/,
  /자살/,
  /자해/,
  /살기\s*싫/,
  /살고\s*싶지\s*않/,
  /사라지고\s*싶/,
  /없어지고\s*싶/,
  /태어나지\s*말/,
  /뛰어내리/,
  /목을?\s*매/,
  /손목\s*긋/,
];

export function checkCrisis(text: string): boolean {
  const flat = text.replace(/\s+/g, " ");
  return CRISIS_PATTERNS.some((pattern) => pattern.test(flat));
}

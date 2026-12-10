/**
 * 바이브 코딩 기록(answers[vibeKey] 의 JSON)에서 어느 시각 이후 코드를 받은 횟수를 센다.
 * 38차 「고쳐짐」 표시(학생 감상)와 교사 패널의 「오늘 고친 횟수」가 같이 쓴다.
 */
export function vibeCountSince(raw: string | undefined, since: number): number {
  if (!raw) return 0;
  try {
    const log = JSON.parse(raw) as { entries?: { at?: number; code?: string }[] };
    return (log.entries ?? []).filter((entry) => entry.code && (entry.at ?? 0) >= since).length;
  } catch {
    return 0;
  }
}

export const fixedSince = (raw: string | undefined, since: number): boolean => vibeCountSince(raw, since) > 0;

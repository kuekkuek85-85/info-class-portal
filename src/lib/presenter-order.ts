/**
 * 라이브 발표 [추첨] 순서 정하기 (teacher/sessions drawPresenters 가 쓴다).
 *
 *  - firstIds: 접속해 있으면 맨 앞 (지난 시간에 미룬 학생 등)
 *  - lastIds : 접속해 있으면 맨 끝 (12/22 교사: 링크가 없던 학생은 마지막 순서)
 *  - confirmed: 「내 앱 최종 확인」[맞아요] 학생. 있으면 가운데 묶음에서 먼저
 *  - drawAll : 절반이 아니라 전원 (마지막 수업)
 *
 * 앞·끝 학생은 인원 수에 포함되어, 절반 모드에서도 빠지지 않는다.
 */
export function arrangePresenters(
  shuffled: string[],
  opts: { firstIds?: string[]; lastIds?: string[]; confirmed?: Set<string> | null; drawAll?: boolean },
): string[] {
  const firstSet = new Set(opts.firstIds ?? []);
  const lastSet = new Set(opts.lastIds ?? []);
  const first = shuffled.filter((sid) => firstSet.has(sid));
  const last = shuffled.filter((sid) => lastSet.has(sid) && !firstSet.has(sid));
  let rest = shuffled.filter((sid) => !firstSet.has(sid) && !lastSet.has(sid));
  if (opts.confirmed) {
    const c = opts.confirmed;
    rest = [...rest.filter((sid) => c.has(sid)), ...rest.filter((sid) => !c.has(sid))];
  }
  const total = opts.drawAll ? shuffled.length : Math.ceil(shuffled.length / 2);
  const middle = rest.slice(0, Math.max(0, total - first.length - last.length));
  return [...first, ...middle, ...last];
}

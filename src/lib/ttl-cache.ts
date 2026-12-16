/**
 * 서버 함수 인스턴스 안의 짧은 공유 캐시 (12/16 반대항전 부하 대응).
 *
 * 같은 인스턴스로 오는 학생·교사 요청이 같은 무거운 집계(대표 게임 22편 읽기, 점수 기록 모으기)를
 * ttlMs 동안 한 번만 계산하고 재사용한다. 계산 중인 약속(Promise)도 공유해 동시에 몰려도 한 번만 읽는다.
 * 실패한 결과는 바로 버려 다음 요청이 다시 읽는다.
 */
type Entry = { at: number; value: Promise<unknown> };

const store = new Map<string, Entry>();
const MAX_KEYS = 200;

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && now - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load();
  if (store.size >= MAX_KEYS) store.clear();
  store.set(key, { at: now, value });
  value.catch(() => {
    if (store.get(key)?.value === value) store.delete(key);
  });
  return value;
}

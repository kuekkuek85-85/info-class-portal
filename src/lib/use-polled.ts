"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * API를 읽어오고, 필요하면 일정 간격으로 다시 읽는다.
 *
 * 교사 화면의 "실시간" 명단은 Firestore 구독이 아니라 이 폴링으로 만든다. 학생 브라우저가
 * Firestore에 직접 붙지 않는 구조를 유지하려면 교사 화면도 서버 API를 거쳐야 하고,
 * 한 반 28명 규모에서는 몇 초 간격 폴링으로 충분하다.
 *
 * 요청은 겹치지 않는다. 이전 요청이 끝난 뒤에야 intervalMs 만큼 기다려 다음 요청을 보낸다.
 * reload 나 url 변경으로 새 폴링이 시작되면 이전 폴링의 늦은 응답은 버린다(최신 응답만 반영).
 *
 * setState는 모두 await 이후에만 일어난다. effect 본문에서 동기적으로 상태를 바꾸면
 * 연쇄 렌더가 생긴다 (react-hooks/set-state-in-effect).
 */
/** 한 번의 폴링 요청이 이보다 오래 걸리면 끊는다. */
const REQUEST_TIMEOUT_MS = 45_000;
/** 실패하면 3초, 6초, 12초 ... 최대 60초 뒤 다시 묻는다 (12/16: 한 번 끊기면 「불러오는 중」에 멈추던 문제) */
const RETRY_BASE_MS = 3_000;
const RETRY_MAX_MS = 60_000;

export function usePolled<T>(url: string | null, intervalMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inflight: AbortController | null = null;

    async function tick(target: string): Promise<boolean> {
      // 응답이 끝없이 늦어 폴링이 멈추지 않게, 오래 걸리는 요청은 끊고 다음 차례에 다시 묻는다.
      const controller = new AbortController();
      inflight = controller;
      const abortTimer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(target, { signal: controller.signal });
        const result = await response.json();
        if (cancelled) return true;

        if (result.ok) {
          setData(result as T);
          setError("");
          return true;
        }
        setError(result.message ?? "불러오지 못했습니다.");
        // 로그인 만료 같은 확정 답은 다시 묻지 않는다. 서버 오류(5xx)만 다시 묻는다
        return response.status < 500;
      } catch {
        if (!cancelled) setError("연결이 끊겼습니다. 잠시 뒤 다시 시도합니다.");
        return false;
      } finally {
        clearTimeout(abortTimer);
        if (inflight === controller) inflight = null;
      }
    }

    let failures = 0;
    async function loop(target: string) {
      // 주기 폴링은 탭이 숨겨진 동안 쉬고, 다시 보이면 이어서 묻는다 (첫 읽기는 숨겨져 있어도 한다)
      if (intervalMs && failures === 0 && typeof document !== "undefined" && document.hidden && reloadedOnce) {
        timer = setTimeout(() => void loop(target), 5_000);
        return;
      }
      reloadedOnce = true;
      const done = await tick(target);
      if (cancelled) return;
      if (!done) {
        // 실패하면 주기가 없는 1회 읽기도 다시 묻는다 (지수 백오프)
        timer = setTimeout(() => void loop(target), Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** failures));
        failures += 1;
        return;
      }
      failures = 0;
      if (!intervalMs) return;
      timer = setTimeout(() => void loop(target), intervalMs);
    }
    let reloadedOnce = false;

    void loop(url);

    return () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
      inflight?.abort();
    };
  }, [url, intervalMs, reloadToken]);

  /** 쓰기 작업 뒤 즉시 다시 읽는다. 다음 폴링을 기다리지 않아도 되게. */
  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { data, error, reload };
}

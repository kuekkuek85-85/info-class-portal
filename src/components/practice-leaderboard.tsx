"use client";

import { useEffect, useState } from "react";

/**
 * 38차 게임별 연습 순위표 (피드백 17). 서버(/api/student/leaderboard)가 순위를 낸다.
 * 친구 게임 보기 창에서는 artifactId, 대표 학생 「내 게임 고치기」에서는 mine 으로 부른다.
 * refreshKey 가 바뀌면(새 기록 저장 뒤) 다시 읽는다.
 */
type Data = { top: { rank: number; label: string; score: number }[]; me: { rank: number; score: number } | null; total: number };

export function PracticeLeaderboard({
  artifactId,
  mine,
  refreshKey = 0,
}: {
  artifactId?: string;
  mine?: boolean;
  refreshKey?: number;
}) {
  const [data, setData] = useState<Data | null>(null);
  const url = mine
    ? "/api/student/leaderboard?mine=1"
    : `/api/student/leaderboard?artifactId=${encodeURIComponent(artifactId ?? "")}`;

  useEffect(() => {
    let alive = true;
    fetch(url)
      .then((response) => response.json())
      .then((result) => {
        if (alive && result.ok) setData({ top: result.top ?? [], me: result.me ?? null, total: result.total ?? 0 });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [url, refreshKey]);

  if (!data) return null;
  return (
    <div className="flex flex-col gap-1 rounded-lg border-2 border-ink bg-surface px-3 py-2">
      <p className="t-body-sm font-bold">🏆 {mine ? "내 게임" : "이 게임"} 순위 TOP 5</p>
      {data.top.length === 0 ? (
        <p className="t-body-sm">아직 기록이 없어요.</p>
      ) : (
        <ol className="flex flex-col gap-0.5">
          {data.top.map((row) => (
            <li key={row.rank} className="t-body-sm">
              <b>{row.rank}위</b> · {row.label} · {row.score.toLocaleString()}점
            </li>
          ))}
        </ol>
      )}
      {!mine && (
        <p className="t-caption font-semibold">
          {data.me ? `내 순위: ${data.me.rank}위 / ${data.total}명` : "내 순위: 아직 기록이 없어요"}
        </p>
      )}
      {mine && data.total > 0 && <p className="t-caption">기록을 낸 친구 {data.total}명</p>}
    </div>
  );
}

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
  return <LeaderList data={data} mine={mine} />;
}

/**
 * 반대항전 반별 순위 (12/16). 대표 게임마다 반별 최고 기록 순위를 점수(1위 4점 ~ 4위 1점)로 더한다.
 * 30초마다 다시 읽는다(반 이름·점수만 오는 작은 응답).
 */
type ClassRow = { classNo: number; points: number; firsts: number; players: number };
export function ClassRankBoard({ refreshKey = 0 }: { refreshKey?: number }) {
  const [rows, setRows] = useState<ClassRow[] | null>(null);
  const [games, setGames] = useState(0);
  const [me, setMe] = useState<{ points: number; place: number; of: number } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    let alive = true;
    fetch("/api/student/leaderboard?classes=1")
      .then((response) => response.json())
      .then((result) => {
        if (alive && result.ok) {
          setRows(result.classes ?? []);
          setGames(result.games ?? 0);
          setMe(result.me ?? null);
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [refreshKey, tick]);
  if (!rows) return null;
  // 동점 반은 같은 메달
  const medal = ["🥇", "🥈", "🥉", "4️⃣"];
  const placeOf = (points: number) => rows.filter((r) => r.points > points).length;
  return (
    <div className="flex flex-col gap-2 rounded-lg border-2 border-ink bg-lime p-3">
      <p className="t-body-lg font-bold">🏁 반대항전 순위</p>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {rows.map((row) => (
          <li key={row.classNo} className="rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-center">
            <p className="t-body font-bold">
              {medal[placeOf(row.points)] ?? ""} 1-{row.classNo}
            </p>
            <p className="t-body-sm">{row.points}점</p>
            <p className="t-caption">1등 게임 {row.firsts}개</p>
          </li>
        ))}
      </ol>
      <p className="t-body-sm font-bold">
        {me ? `내 개인점수 ${me.points}점 · 전체 ${me.place}등 / ${me.of}명` : "내 개인점수: 아직 없어요 (게임마다 10등 안에 들면 점수가 생겨요)"}
      </p>
      <p className="t-caption">
        대표 게임 {games}개마다 1~4반 전체 순위로 1등 10점 ~ 10등 1점을 받아요. 우리 반 모두의 점수를 더해 겨뤄요.
      </p>
    </div>
  );
}

function LeaderList({ data, mine }: { data: Data; mine?: boolean }) {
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

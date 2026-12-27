"use client";

import { useEffect, useState } from "react";

import { dateWords, diarySentence, moodWeather, type InfoDiary, type DiaryLine } from "@/lib/info-diary";

/**
 * 「나의 정보 일기」 (정보 12/28). 본인 마음 체크인·성찰을 차시마다 일기 한 칸으로, 위에 쌓인 양·마음 동물·배지·인사이트,
 * 우리 반 친구들의 마음(라벨 집계 숫자만)을 보여 준다. 읽기 전용. 휴대폰 기준.
 * 이유·성찰은 학생이 쓴 원문 그대로 (AI 로 다시 쓰지 않음). AI 총평은 마음일기 라우트(라벨·숫자만)에서 받는다.
 */

const PAPER = {
  backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent 27px, rgba(120,140,170,0.18) 27px, rgba(120,140,170,0.18) 28px)",
  backgroundColor: "#fffdf6",
} as const;

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-4 py-3">
      <p className="t-caption font-semibold">{title}</p>
      <div className="mt-1.5 flex flex-col gap-1.5">{children}</div>
    </div>
  );
}

function Line({ children }: { children: React.ReactNode }) {
  return <p className="t-body-sm leading-relaxed">{children}</p>;
}

function Entry({ line }: { line: DiaryLine }) {
  const [open, setOpen] = useState(false);
  const clamp = open ? "" : "line-clamp-1";
  const weather = line.mood ? moodWeather(line.mood) : null;
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setOpen((v) => !v);
        }}
        className="w-full cursor-pointer rounded-xl border border-line px-3 py-1.5 text-left"
        style={PAPER}
        aria-expanded={open}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="t-caption font-semibold">{dateWords(line.date).long}</span>
          {line.mood && (
            <span className="flex shrink-0 items-center gap-1 t-caption">
              <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full border border-ink/30" style={{ background: line.mood.color }} />
              {line.mood.label} {weather?.icon}
            </span>
          )}
        </div>
        <p className="text-[15px] leading-7">{diarySentence(line)}</p>
        {line.mood?.reason && <p className={`text-sm leading-7 text-muted ${clamp}`}>&lsquo;{line.mood.reason}&rsquo;</p>}
        {line.reflection.length > 0 && (
          <p className={`text-sm leading-7 ${clamp}`}>
            <span className="font-semibold">성찰: </span>
            {line.reflection.join(" / ")}
          </p>
        )}
      </div>
    </li>
  );
}

export function InfoDiaryView() {
  const [diary, setDiary] = useState<InfoDiary | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const result = await (await fetch("/api/student/info-diary")).json();
        if (cancelled) return;
        if (result.ok) setDiary(result.diary);
        else setError(result.message ?? "일기를 불러오지 못했어요.");
      } catch {
        if (!cancelled) setError("일기를 불러오지 못했어요.");
      }
      // AI 총평은 기존 마음일기에서 (라벨·숫자만 보낸 것). 실패해도 일기는 그대로
      try {
        const r = await (await fetch("/api/student/mood-report")).json();
        if (!cancelled && r.ok && r.summary) setSummary(String(r.summary));
      } catch {
        // 총평 없이
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <p className="rounded-xl border border-line bg-card px-4 py-4 text-sm text-muted">{error}</p>;
  if (!diary) return <p className="rounded-xl border border-line bg-card px-4 py-4 text-sm text-muted">내 일기를 펼치는 중…</p>;

  const { totals, insights: ins, animal, level } = diary;
  const since = totals.firstDate ? dateWords(totals.firstDate).short : "";
  const ch = ins.change;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="t-headline">나의 정보 일기</h2>

      {/* 쌓인 양 */}
      <div className="rounded-2xl border border-ink bg-lime/50 px-4 py-4">
        <p className="t-subhead">너의 2학기가 이만큼 쌓였어요</p>
        <p className="mt-1 t-body">
          {since && `${since}부터 `}체크인 <b>{totals.checkins}</b>번, 성찰 <b>{totals.reflections}</b>번, 쓴 글자 <b>{totals.chars}</b>자
        </p>
        <p className="mt-1 t-caption">
          Lv.{level.level} · 기록 {level.points}개 · 다음 단계까지 {level.next}개
        </p>
      </div>

      {/* 나의 마음 동물 (본인만) */}
      <div className="rounded-3xl border-2 border-ink bg-white px-4 py-4 text-center shadow-sm">
        <p className="t-caption font-semibold">나의 마음 동물</p>
        <p className="mt-1 text-6xl leading-none" aria-hidden="true">{animal.emoji}</p>
        <p className="mt-2 t-subhead">{animal.nickname}</p>
        <ul className="mt-2 flex flex-col gap-1 text-left">
          {animal.reasons.map((r, i) => (
            <li key={i} className="t-body-sm">· {r}</li>
          ))}
        </ul>
        <p className="mt-2 rounded-xl bg-background px-3 py-2 t-body-sm">{summary ?? animal.cheer}</p>
      </div>

      {/* 배지 */}
      {diary.badges.length > 0 && (
        <Card title="내가 받은 배지">
          <ul className="flex flex-wrap gap-1.5">
            {diary.badges.map((b) => (
              <li key={b.name} className="rounded-full border border-ink bg-lime px-2.5 py-1 text-xs">
                <b>{b.name}</b> {b.desc}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* 인사이트: 그때와 지금 */}
      <Card title="그때와 지금">
        {ch.moodBefore && ch.moodAfter && (
          <Line>
            {ch.moodBefore === ch.moodAfter
              ? `처음부터 지금까지 '${ch.moodBefore}' 마음을 가장 자주 골랐어요.`
              : `처음에는 '${ch.moodBefore}' 마음이 많았고, 요즘은 '${ch.moodAfter}' 마음이 많아요.`}
          </Line>
        )}
        {ch.valenceBefore !== null && ch.valenceAfter !== null && ch.valenceAfter - ch.valenceBefore >= 0.5 && (
          <Line>뒤로 갈수록 마음 날씨가 더 맑아졌어요.</Line>
        )}
        {ch.charsBefore !== null && ch.charsAfter !== null && (
          <Line>
            성찰 한 번에 평균 {ch.charsBefore}자 쓰다가, 요즘은 {ch.charsAfter}자를 써요.
          </Line>
        )}
        {ins.best && <Line>마음이 가장 밝았던 날: {dateWords(ins.best.date).short} ({ins.best.label})</Line>}
        {ins.hardest && ins.best && ins.hardest.date !== ins.best.date && (
          <Line>마음이 무거웠던 날: {dateWords(ins.hardest.date).short} ({ins.hardest.label})</Line>
        )}
        {ins.longest && <Line>성찰을 가장 길게 쓴 날: {dateWords(ins.longest.date).short}, {ins.longest.chars}자</Line>}
        {ins.words.length > 0 && <Line>자주 쓴 낱말: {ins.words.map((w) => `'${w.word}'`).join(", ")}</Line>}
        {(ins.checkinStreak >= 2 || ins.reflectionStreak >= 2) && (
          <Line>
            가장 긴 연속 기록: 체크인 {ins.checkinStreak}번, 성찰 {ins.reflectionStreak}번
          </Line>
        )}
      </Card>

      {/* 우리 반 친구들의 마음 (라벨 집계만) */}
      <Card title="우리 반 친구들의 마음">
        {diary.classFew || diary.classTop.length === 0 ? (
          <Line>응답이 적어요.</Line>
        ) : (
          <Line>
            가장 많이 고른 마음: {diary.classTop.map((c) => `'${c.label}'`).join(", ")}
          </Line>
        )}
        {ins.sameAsMe && <Line>나처럼 &lsquo;{ins.sameAsMe.label}&rsquo; 마음을 고른 친구가 {ins.sameAsMe.friends}명 있었어요.</Line>}
        {ins.empathy && (
          <Line>
            {ins.empathy.heading} 때 우리 반은 &lsquo;{ins.empathy.classTop}&rsquo; 마음이 가장 많았어요. 그때 나만 그런 게 아니었어요.
          </Line>
        )}
        {diary.classAnimals.length > 0 && (
          <Line>우리 반 마음 동물: {diary.classAnimals.map((a) => `${a.emoji} ${a.name} ${a.students}명`).join(", ")}</Line>
        )}
        <p className="t-caption">이름 없이 숫자만 모았어요. 5명보다 적은 칸은 숨겨요.</p>
      </Card>

      {/* 일기장: 묶음마다, 차시마다 한 칸. 누르면 이유·성찰 전체 */}
      {diary.units.map((u) => (
        <div key={u.heading} className="flex flex-col gap-1.5">
          <div className="mt-2 px-1">
            <p className="t-subhead">{u.heading}</p>
            <p className="t-caption">
              {u.classTop ? `그때 우리 반은 '${u.classTop}' 마음이 가장 많았어요.` : "그때 우리 반 마음은 응답이 적어요."}
            </p>
          </div>
          <ul className="flex flex-col gap-1.5">
            {u.lines.map((l) => (
              <Entry key={l.sessionId} line={l} />
            ))}
          </ul>
        </div>
      ))}
      <p className="t-caption px-1">이 일기는 나만 봐요. 한 칸을 누르면 그날 쓴 글이 다 보여요.</p>
    </section>
  );
}

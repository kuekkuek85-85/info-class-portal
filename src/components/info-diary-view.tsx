"use client";

import { useEffect, useState } from "react";

import { comfortLine, dateWords, diarySentence, moodWeather, type InfoDiary, type DiaryLine } from "@/lib/info-diary";

/**
 * 「나의 정보 일기」 (정보 12/28, 1-1·1-2 사실상 마지막 수업).
 * 교사: 조금 감성적으로, 말랑말랑하게, 몽글몽글하게 마무리하고 싶다. 그래서 파스텔·둥근 종이 느낌, 다정한 말투.
 *
 * 세 장(12/27 교사, 사회정서 흐름): 1장 나를 알아요(쌓인 양, 그때와 지금, 마음 요정 카드)
 *   > 2장 나를 표현했어요(쓴 글자, 자주 쓴 낱말, 배지, 일기장) > 3장 친구의 마음도 보여요(우리 반 익명 집계).
 * 본인 기록은 한 건도 빼지 않고 원문 그대로. 우리 반은 라벨 집계 숫자만(5명 미만 숨김). 읽기 전용, 휴대폰 기준.
 * AI 총평은 마음일기 라우트(라벨·숫자만)에서 받아 동물 카드 응원으로 쓴다.
 */

const PAPER = {
  backgroundImage:
    "repeating-linear-gradient(to bottom, transparent 0, transparent 27px, rgba(160,150,200,0.16) 27px, rgba(160,150,200,0.16) 28px)",
  backgroundColor: "#fffdf8",
} as const;

/** 파스텔 카드 (둥근 모서리, 작은 반짝이) */
function Soft({ tone, title, children }: { tone: string; title: string; children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-3xl px-4 py-4" style={{ background: tone }}>
      <span aria-hidden="true" className="absolute right-3 top-2 text-sm opacity-60">
        ✦ ☁
      </span>
      <p className="text-sm font-semibold text-ink/80">{title}</p>
      <div className="mt-2 flex flex-col gap-1.5">{children}</div>
    </div>
  );
}

function Line({ children }: { children: React.ReactNode }) {
  return <p className="text-[15px] leading-relaxed">{children}</p>;
}

function Entry({ line }: { line: DiaryLine }) {
  const [open, setOpen] = useState(false);
  const clamp = open ? "" : "line-clamp-1";
  const weather = line.mood ? moodWeather(line.mood) : null;
  const comfort = comfortLine(line);
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setOpen((v) => !v);
        }}
        className="w-full cursor-pointer rounded-2xl border border-[#e8e1f2] px-3 py-1.5 text-left shadow-[0_1px_0_rgba(160,150,200,0.15)]"
        style={PAPER}
        aria-expanded={open}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink/70">{dateWords(line.date).long}</span>
          {line.mood && (
            <span className="flex shrink-0 items-center gap-1 text-xs text-ink/70">
              <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: line.mood.color }} />
              {line.mood.label} {weather?.icon}
            </span>
          )}
        </div>
        <p className="text-[15px] leading-7">{diarySentence(line)}</p>
        {line.mood?.reason && <p className={`text-sm leading-7 text-ink/60 ${clamp}`}>&lsquo;{line.mood.reason}&rsquo;</p>}
        {line.reflection.length > 0 && (
          <p className={`text-sm leading-7 ${clamp}`}>
            <span className="font-semibold">성찰: </span>
            {line.reflection.join(" / ")}
          </p>
        )}
        {/* 무거운 마음이었던 날에는 다정한 한 줄 (정해진 문구) */}
        {comfort && <p className="text-xs leading-6 text-[#9a7bc4]">♡ {comfort}</p>}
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

  if (error) return <p className="rounded-2xl bg-[#f6f1fb] px-4 py-4 text-sm text-muted">{error}</p>;
  if (!diary) return <p className="rounded-2xl bg-[#f6f1fb] px-4 py-4 text-sm text-muted">내 일기를 펼치는 중이에요…</p>;

  const { totals, insights: ins, animal, level } = diary;
  const since = totals.firstDate ? dateWords(totals.firstDate).short : "";
  const ch = ins.change;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="t-headline">나의 정보 일기 ✦</h2>

      {/* ───── 1장. 나를 알아요 (자기 인식) ───── */}
      <Chapter no="첫째 장" title="나를 알아요" />
      <Soft tone="linear-gradient(160deg,#fde8ef,#efe6fb)" title="2학기 동안 네 마음이 이만큼 쌓였어요">
        <p className="text-[17px] leading-relaxed">
          {since && `${since}부터 `}마음 체크인 <b>{totals.checkins}</b>번, 성찰 <b>{totals.reflections}</b>번
        </p>
        <p className="text-sm text-ink/70">일기장 Lv.{level.level} · 한 장 한 장이 모여 여기까지 왔어요</p>
      </Soft>

      <Soft tone="linear-gradient(160deg,#fff3dc,#fde8ef)" title="그때와 지금">
        {ch.moodBefore && ch.moodAfter && (
          <Line>
            {ch.moodBefore === ch.moodAfter
              ? `처음부터 지금까지 '${ch.moodBefore}' 마음이 곁에 있었어요.`
              : `처음엔 '${ch.moodBefore}' 마음이 많았는데, 요즘은 '${ch.moodAfter}' 마음이 많아요.`}
          </Line>
        )}
        {ch.valenceBefore !== null && ch.valenceAfter !== null && ch.valenceAfter - ch.valenceBefore >= 0.5 && (
          <Line>뒤로 갈수록 마음 날씨가 조금씩 맑아졌어요.</Line>
        )}
        {ins.best && <Line>마음이 가장 반짝인 날: {dateWords(ins.best.date).short} ({ins.best.label})</Line>}
        {ins.hardest && ins.best && ins.hardest.date !== ins.best.date && (
          <Line>{dateWords(ins.hardest.date).short}처럼 마음이 무거웠던 날도 잘 지나왔어요.</Line>
        )}
      </Soft>

      {/* 나의 마음 요정 카드 (본인만, 캡처해 간직하기 좋게). 단추를 눌러 연다 (12/29 교사) */}
      <FairyCardReveal animal={animal} cheer={summary ?? animal.cheer} />

      {/* ───── 2장. 나를 표현했어요 (자기 표현) ───── */}
      <Chapter no="둘째 장" title="나를 표현했어요" />
      <Soft tone="linear-gradient(160deg,#eef7e4,#e6eefb)" title="네가 꺼내 놓은 마음들이 여기 다 남아 있어요">
        <Line>
          그동안 쓴 글자는 모두 <b>{totals.chars}</b>자예요.
        </Line>
        {ch.charsBefore !== null && ch.charsAfter !== null && (
          <Line>
            성찰은 한 번에 {ch.charsBefore}자쯤 쓰다가, 요즘은 {ch.charsAfter}자쯤 써요.
          </Line>
        )}
        {ins.longest && <Line>가장 길게 쓴 날: {dateWords(ins.longest.date).short}, {ins.longest.chars}자</Line>}
        {ins.words.length > 0 && <Line>자주 쓴 낱말: {ins.words.map((w) => `'${w.word}'`).join(", ")}</Line>}
        {(ins.checkinStreak >= 2 || ins.reflectionStreak >= 2) && (
          <Line>
            가장 길게 이어 쓴 기록: 체크인 {ins.checkinStreak}번, 성찰 {ins.reflectionStreak}번
          </Line>
        )}
        {diary.badges.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {diary.badges.map((b) => (
              <li key={b.name} className="rounded-full bg-white/85 px-2.5 py-1 text-xs">
                <b>{b.name}</b> {b.desc}
              </li>
            ))}
          </ul>
        )}
      </Soft>

      <p className="px-1 text-sm text-ink/70">한 칸을 누르면 그날 쓴 글이 다 보여요. 이 일기는 나만 봐요.</p>
      {diary.units.map((u) => (
        <div key={u.heading} className="flex flex-col gap-1.5">
          <div className="mt-1 px-1">
            <p className="font-semibold">☁ {u.heading}</p>
            <p className="text-xs text-ink/60">
              {u.classTop ? `그때 우리 반은 '${u.classTop}' 마음이 가장 많았어요.` : "그때 우리 반 마음은 응답이 적어 살짝 숨겨 두었어요."}
            </p>
          </div>
          <ul className="flex flex-col gap-1.5">
            {u.lines.map((l) => (
              <Entry key={l.sessionId} line={l} />
            ))}
          </ul>
        </div>
      ))}

      {/* ───── 3장. 친구의 마음도 보여요 (공감, 라벨 집계 숫자만) ───── */}
      <Chapter no="셋째 장" title="친구의 마음도 보여요" />
      <Soft tone="linear-gradient(160deg,#e3f3ee,#e6eefb)" title="우리 반 친구들의 마음">
        {diary.classFew || diary.classTop.length === 0 ? (
          <Line>응답이 적어서 살짝 숨겨 두었어요.</Line>
        ) : (
          <Line>우리 반이 가장 많이 고른 마음은 {diary.classTop.map((c) => `'${c.label}'`).join(", ")}이었어요.</Line>
        )}
        {ins.sameAsMe && (
          <Line>
            나처럼 &lsquo;{ins.sameAsMe.label}&rsquo; 마음을 고른 친구가 {ins.sameAsMe.friends}명이나 있었어요.
          </Line>
        )}
        {ins.empathy && (
          <Line>
            {ins.empathy.heading} 때 우리 반에는 &lsquo;{ins.empathy.classTop}&rsquo; 마음이 가장 많았어요. 그때 나만 그런 게 아니었어요.
          </Line>
        )}
        {diary.classAnimals.length > 0 && (
          <Line>우리 반 마음 요정: {diary.classAnimals.map((a) => `${a.emoji} ${a.name} ${a.students}명`).join(", ")}</Line>
        )}
        <p className="text-xs text-ink/60">이름 없이 숫자만 모았어요. 5명보다 적은 칸은 숨겨요.</p>
      </Soft>
    </section>
  );
}

/**
 * 마음 요정 카드. 처음엔 덮여 있고 단추를 누르면 짜잔 하고 나온다.
 * 왼쪽은 그림과 이름, 오른쪽은 능력치와 설명 (좁은 휴대폰에서는 위아래).
 */
function FairyCardReveal({ animal, cheer }: { animal: InfoDiary["animal"]; cheer: string }) {
  const [open, setOpen] = useState(false);
  const power = animal.power;
  const fallback = `/fairies/${animal.key}.webp`;

  // 누르자마자 그림이 보이게 미리 받아 둔다
  useEffect(() => {
    new Image().src = animal.image;
  }, [animal.image]);

  return (
    <div className="rounded-[30px] p-[3px] shadow-sm" style={{ background: "linear-gradient(135deg,#f9c6dc,#cdb8f5,#a9dcf2,#fbe3a6,#f9c6dc)" }}>
      <div
        className="relative overflow-hidden rounded-[27px] px-5 py-5"
        style={{ background: "linear-gradient(170deg,#fffafd 0%,#f3eefe 55%,#ebf6fc 100%)" }}
      >
        <span aria-hidden="true" className="absolute left-3 top-2 text-base text-[#c9a7f0]">✦</span>
        <span aria-hidden="true" className="absolute right-4 top-3 text-sm text-[#f3a9c8]">✧</span>
        <span aria-hidden="true" className="absolute bottom-3 left-5 text-sm text-[#9fd3ee]">✧</span>
        <span aria-hidden="true" className="absolute bottom-4 right-4 text-base text-[#f6c96b]">✦</span>
        <p className="text-center text-xs font-semibold tracking-wide text-ink/60">나의 마음 요정 카드</p>

        {!open ? (
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <div
              aria-hidden="true"
              className="fairy-wait flex aspect-square w-44 items-center justify-center rounded-3xl border-4 border-white text-6xl text-white shadow-md"
              style={{ background: "linear-gradient(135deg,#f6b8cf,#b9a6f2,#9fd3ee)" }}
            >
              ?
            </div>
            <p className="text-[15px] leading-relaxed">2학기 동안 모은 마음으로 태어난 요정이 기다리고 있어요.</p>
            <button type="button" onClick={() => setOpen(true)} className="pill pill-primary text-lg">
              ✦ 내 요정 만나기
            </button>
          </div>
        ) : (
          <div className="mt-2 grid items-center gap-5 sm:grid-cols-2">
            <div className="relative text-center" aria-live="polite">
              <div className="fairy-pop">
                <FairyPicture src={animal.image} fallback={fallback} emoji={animal.emoji} />
              </div>
              {SPARKS.map(([x, y, color], i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className="fairy-spark pointer-events-none absolute left-1/2 top-[38%] text-2xl"
                  style={{ color, "--sx": `${x}px`, "--sy": `${y}px` } as React.CSSProperties}
                >
                  ✦
                </span>
              ))}
              <p className="fairy-late mt-3 break-keep text-xl font-semibold leading-snug">{animal.fairy}</p>
            </div>
            <div className="fairy-late">
              <p className="text-sm font-semibold text-ink/80">{animal.nickname}</p>
              {animal.basis ? <p className="mt-1 text-xs leading-relaxed text-ink/60">✧ {animal.basis}</p> : null}
              <div className="mt-3 flex flex-col gap-1.5">
                <Bar label="밝음" value={power.bright} color="#f6b8cf" />
                <Bar label="기운" value={power.energy} color="#b9a6f2" />
                <Bar label="꾸준함" value={power.steady} color="#9fd3ee" />
              </div>
              <ul className="mt-3 flex flex-col gap-1">
                {animal.reasons.map((r, i) => (
                  <li key={i} className="text-[14px] leading-relaxed">
                    ✧ {r}
                  </li>
                ))}
              </ul>
              <p className="mt-3 rounded-2xl bg-white/85 px-3 py-2 text-[15px] leading-relaxed">{cheer}</p>
              <p className="mt-2 text-xs text-ink/50">화면을 캡처해서 간직해도 좋아요</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** 카드가 열릴 때 퍼지는 반짝이: 가로, 세로, 색 */
const SPARKS: [number, number, string][] = [
  [-150, -90, "#f3a9c8"],
  [-90, -140, "#f6c96b"],
  [0, -160, "#b9a6f2"],
  [90, -140, "#9fd3ee"],
  [150, -90, "#f3a9c8"],
  [160, 40, "#f6c96b"],
  [-160, 40, "#9fd3ee"],
  [110, 120, "#b9a6f2"],
  [-110, 120, "#f6c96b"],
];

function Chapter({ no, title }: { no: string; title: string }) {
  return (
    <div className="mt-3 flex items-center gap-2 px-1">
      <span className="rounded-full bg-[#efe6fb] px-2.5 py-0.5 text-xs font-semibold text-ink/70">{no}</span>
      <p className="text-lg font-semibold">{title}</p>
    </div>
  );
}

function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-xs font-semibold text-ink/70">{label}</span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white">
        <span className="block h-full rounded-full" style={{ width: `${value}%`, background: color }} />
      </span>
    </div>
  );
}

/** 요정 그림. 나만의 카드 그림을 못 불러오면 기본 동물 그림, 그것도 없으면 동물 기호로 */
function FairyPicture({ src, fallback, emoji }: { src: string; fallback: string; emoji: string }) {
  const [tries, setTries] = useState(0);
  const current = tries === 0 ? src : fallback;
  if (tries >= 2 || (tries === 1 && fallback === src)) {
    return (
      <p className="mt-2 text-7xl leading-none" aria-hidden="true">
        {emoji}
      </p>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img key={current} src={current} alt="" onError={() => setTries((n) => n + 1)} className="mx-auto aspect-square w-full max-w-[420px] rounded-2xl object-cover" />
  );
}
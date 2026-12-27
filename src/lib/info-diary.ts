/**
 * 「나의 정보 일기」 (정보 12/28, 교사: 그동안 모은 마음과 성찰이 헛수고가 아니었다는 걸 보여 주고 싶다).
 *
 * 순수 함수만 둔다. 라우트(/api/student/info-diary)가 본인 기록과 우리 반 집계 숫자를 넣어 부른다.
 *  - 본인 마음 체크인은 한 건도 빼지 않는다 (묶음별로 나눠 차시마다 한 줄)
 *  - 인사이트·배지는 계산만. 꾸준함과 성장만 칭찬하고, 다른 학생과 견주지 않는다
 *  - 우리 반 마음은 감정 라벨 집계 숫자만. 한 칸 응답이 5명 미만이면 숫자를 숨긴다
 *  - 위기 낱말이 보이는 성찰은 일기에는 그대로, 「자주 쓴 낱말」에서는 뺀다
 */

export interface DiaryMood {
  label: string;
  color: string;
  /** 기분 -5 ~ +5 */
  valence: number;
  /** 기운 -5 ~ +5 */
  arousal: number;
  reason: string;
}

export interface DiaryLine {
  sessionId: string;
  date: string;
  lessonNo: number;
  title: string;
  activityId: string;
  mood: DiaryMood | null;
  /** 그 차시 성찰 답 (빈 답은 뺀 것) */
  reflection: string[];
}

export interface DiaryUnit {
  heading: string;
  lines: DiaryLine[];
  /** 묶음 안 내 마음 평균(소수 한 자리), 체크인이 없으면 null */
  avgValence: number | null;
  /** 그때 우리 반에서 가장 많이 고른 마음. 응답이 적으면 null */
  classTop: string | null;
  classFew: boolean;
}

export interface Badge {
  name: string;
  desc: string;
}

/** 우리 반 집계 (서버가 라벨만 센 숫자) */
export interface ClassMoodCounts {
  /** 반 전체: 라벨 → 고른 횟수와 그 마음을 한 번이라도 고른 학생 수 */
  overall: Record<string, LabelCount>;
  /** 반 전체 응답한 학생 수 */
  students: number;
  /** 묶음 heading → 라벨별 횟수, 응답한 학생 수 */
  byUnit: Record<string, { labels: Record<string, LabelCount>; students: number }>;
}

export interface LabelCount {
  times: number;
  students: number;
}

export const MIN_CLASS_CELL = 5;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** 차시마다 묶음을 정한다. 이름표에 없는 통은 바로 앞 차시 묶음에 (오리엔테이션은 첫 묶음) */
export function groupLines(
  lines: DiaryLine[],
  sections: { activityId: string; heading: string }[],
): { heading: string; lines: DiaryLine[] }[] {
  const headings = [...new Set(sections.map((s) => s.heading))];
  const sorted = [...lines].sort((a, b) => a.date.localeCompare(b.date) || a.lessonNo - b.lessonNo);
  const buckets = new Map<string, DiaryLine[]>();
  let last = headings[0] ?? "수업";
  for (const line of sorted) {
    const heading = sections.find((s) => s.activityId === line.activityId)?.heading ?? last;
    last = heading;
    buckets.set(heading, [...(buckets.get(heading) ?? []), line]);
  }
  const order = [...headings, ...[...buckets.keys()].filter((h) => !headings.includes(h))];
  return order.filter((h) => buckets.has(h)).map((heading) => ({ heading, lines: buckets.get(heading)! }));
}

const STOP = new Set([
  "오늘", "그리고", "너무", "정말", "진짜", "그냥", "조금", "많이", "하는", "했다", "했어요", "있다", "있어요", "없다", "같다", "같아요",
  "것을", "것이", "것은", "내가", "나는", "제가", "저는", "우리", "그래서", "하지만", "그런데", "때문에", "이번", "다음", "시간", "수업",
  "생각", "있는", "없는", "하고", "해서", "하면", "되는", "된다", "좋다", "이다", "입니다", "합니다", "어떤", "무엇", "모르겠다",
]);
const TAIL = /(에서는|에서|으로|에게|까지|부터|처럼|보다|이랑|하고|이고|라서|해서|는데|지만|어요|아요|에요|예요|이다|이랑|은|는|이|가|을|를|에|로|와|과|도|만|의|요|다|고|서|게|지|네|죠|랑)$/;

/** 성찰에서 자주 쓴 낱말 (형태소 분석 없이 조사·어미만 떼는 정도). 위기 글은 뺀다 */
export function topWords(texts: string[], isCrisis: (t: string) => boolean, limit = 5): { word: string; times: number }[] {
  const freq = new Map<string, number>();
  for (const text of texts) {
    if (isCrisis(text)) continue;
    for (const raw of text.split(/[^가-힣a-zA-Z]+/)) {
      const word = raw.length > 2 ? raw.replace(TAIL, "") : raw;
      if (word.length < 2 || STOP.has(word) || STOP.has(raw)) continue;
      freq.set(word, (freq.get(word) ?? 0) + 1);
    }
  }
  return [...freq.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word, times]) => ({ word, times }));
}

function longestRun(flags: boolean[]): number {
  let best = 0;
  let run = 0;
  for (const f of flags) {
    run = f ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** 가장 많이 고른 마음. 그 마음을 고른 학생이 5명 미만이면 숨긴다 */
function topLabel(labels: Record<string, LabelCount>): string | null {
  const top = Object.entries(labels).sort((a, b) => b[1].times - a[1].times)[0];
  return top && top[1].students >= MIN_CLASS_CELL ? top[0] : null;
}

const charsOf = (line: DiaryLine) => line.reflection.join("").replace(/\s/g, "").length;

export function buildDiary(
  lines: DiaryLine[],
  sections: { activityId: string; heading: string }[],
  classMoods: ClassMoodCounts,
  isCrisis: (t: string) => boolean,
  classAnimals: ReturnType<typeof animalDistribution> = [],
) {
  const sorted = [...lines].sort((a, b) => a.date.localeCompare(b.date) || a.lessonNo - b.lessonNo);
  const moods = sorted.filter((l) => l.mood);
  const refls = sorted.filter((l) => l.reflection.length > 0);
  const chars = refls.reduce((s, l) => s + charsOf(l), 0);

  const units: DiaryUnit[] = groupLines(sorted, sections).map((u) => {
    const vs = u.lines.filter((l) => l.mood).map((l) => l.mood!.valence);
    const cls = classMoods.byUnit[u.heading];
    const top = cls && cls.students >= MIN_CLASS_CELL ? topLabel(cls.labels) : null;
    return {
      heading: u.heading,
      lines: u.lines,
      avgValence: vs.length ? round1(vs.reduce((s, v) => s + v, 0) / vs.length) : null,
      classTop: top,
      classFew: top === null,
    };
  });

  /* 쌓인 양 */
  const totals = {
    checkins: moods.length,
    reflections: refls.length,
    chars,
    firstDate: sorted[0]?.date ?? "",
    lessons: sorted.length,
  };

  /* 변화: 처음 절반과 뒤 절반 */
  const half = <T,>(list: T[]) => [list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2))] as const;
  const freqTop = (list: DiaryLine[]) => {
    const f = new Map<string, number>();
    for (const l of list) f.set(l.mood!.label, (f.get(l.mood!.label) ?? 0) + 1);
    return [...f.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  };
  const avg = (ns: number[]) => (ns.length ? round1(ns.reduce((s, n) => s + n, 0) / ns.length) : null);
  const [m1, m2] = half(moods);
  const [r1, r2] = half(refls);
  const change = {
    moodBefore: m1.length ? freqTop(m1) : null,
    moodAfter: m2.length ? freqTop(m2) : null,
    valenceBefore: avg(m1.map((l) => l.mood!.valence)),
    valenceAfter: avg(m2.map((l) => l.mood!.valence)),
    charsBefore: r1.length ? Math.round(r1.reduce((s, l) => s + charsOf(l), 0) / r1.length) : null,
    charsAfter: r2.length ? Math.round(r2.reduce((s, l) => s + charsOf(l), 0) / r2.length) : null,
  };

  /* 그 밖의 인사이트 */
  const moodFreq = new Map<string, number>();
  for (const l of moods) moodFreq.set(l.mood!.label, (moodFreq.get(l.mood!.label) ?? 0) + 1);
  const top = [...moodFreq.entries()].sort((a, b) => b[1] - a[1])[0];
  const pick = (l: DiaryLine | undefined) => (l ? { date: l.date, lessonNo: l.lessonNo, title: l.title, label: l.mood?.label ?? "" } : null);
  const best = pick([...moods].sort((a, b) => b.mood!.valence - a.mood!.valence)[0]);
  const hardest = pick([...moods].sort((a, b) => a.mood!.valence - b.mood!.valence)[0]);
  const longest = [...refls].sort((a, b) => charsOf(b) - charsOf(a))[0];
  const checkinStreak = longestRun(sorted.map((l) => Boolean(l.mood)));
  const reflectionStreak = longestRun(sorted.map((l) => l.reflection.length > 0));
  const sunny = moods.filter((l) => l.mood!.valence > 0).length;

  /* 우리 반과 공감 한 줄: 내가 가장 힘들었던 묶음에서, 우리 반이 많이 고른 마음 */
  const hardUnit = [...units].filter((u) => u.avgValence !== null).sort((a, b) => a.avgValence! - b.avgValence!)[0];
  const myTop = top?.[0] ?? null;
  // 나 말고 그 마음을 한 번이라도 고른 친구 수. 5명 미만이면 숨긴다
  const sameStudents = myTop ? (classMoods.overall[myTop]?.students ?? 0) - 1 : 0;
  const sameAsMe = myTop && sameStudents >= MIN_CLASS_CELL ? sameStudents : null;
  // TOP 5: 고른 학생이 5명 이상인 마음만, 횟수는 내보내지 않고 순서만
  const classTop = classMoods.students >= MIN_CLASS_CELL
    ? Object.entries(classMoods.overall)
        .filter(([, c]) => c.students >= MIN_CLASS_CELL)
        .sort((a, b) => b[1].times - a[1].times)
        .slice(0, 5)
        .map(([label, c]) => ({ label, students: c.students }))
    : [];

  /* 배지: 꾸준함과 성장만. 기록이 적어도 「첫걸음」은 받는다 */
  const badges: Badge[] = [];
  if (sorted.length > 0) badges.push({ name: "첫걸음", desc: "정보 일기의 첫 장을 썼어요" });
  if (moods.length >= 10) badges.push({ name: "꾸준왕", desc: `마음 체크인 ${moods.length}번` });
  if (refls.length >= 10) badges.push({ name: "성찰 장인", desc: `성찰 ${refls.length}번, ${chars}자` });
  if (sunny >= 5) badges.push({ name: "마음 날씨 맑음", desc: `맑은 마음 ${sunny}번` });
  if (checkinStreak >= 5) badges.push({ name: "연속 기록", desc: `체크인 ${checkinStreak}번 연속` });
  if (change.charsBefore !== null && change.charsAfter !== null && change.charsAfter > change.charsBefore) {
    badges.push({ name: "쑥쑥 성장", desc: `성찰이 평균 ${change.charsBefore}자에서 ${change.charsAfter}자로` });
  }

  /* 레벨: 체크인과 성찰 한 번에 1점, 10점마다 한 단계 */
  const points = moods.length + refls.length;
  const level = { level: 1 + Math.floor(points / 10), points, next: 10 - (points % 10) };

  return {
    totals,
    units,
    insights: {
      topMood: top ? { label: top[0], times: top[1] } : null,
      best,
      hardest,
      longest: longest ? { date: longest.date, lessonNo: longest.lessonNo, title: longest.title, chars: charsOf(longest) } : null,
      words: topWords(refls.flatMap((l) => l.reflection), isCrisis),
      checkinStreak,
      reflectionStreak,
      change,
      empathy: hardUnit && hardUnit.classTop ? { heading: hardUnit.heading, classTop: hardUnit.classTop } : null,
      sameAsMe: myTop && sameAsMe !== null ? { label: myTop, friends: sameAsMe } : null,
    },
    classTop,
    classFew: classMoods.students < MIN_CLASS_CELL,
    badges,
    level,
    animal: animalCard(sorted),
    classAnimals,
  };
}

export type InfoDiary = ReturnType<typeof buildDiary>;

/* ───────────── 일기 문장 (정해진 규칙, AI 없음) ───────────── */

const IRREGULAR: Record<string, string> = {
  기쁜: "기뻤어요",
  슬픈: "슬펐어요",
  "골치 아픈": "골치 아팠어요",
  "더없이 행복한": "더없이 행복했어요",
  희망찬: "희망찼어요",
  지친: "지쳤어요",
  "생각에 잠긴": "생각에 잠겼어요",
  "진이 빠진": "진이 빠졌어요",
  축복받은: "축복받은 기분이었어요",
  소외된: "소외된 느낌이었어요",
  소모된: "힘을 다 쓴 느낌이었어요",
  기죽은: "기가 죽었어요",
  역겨운: "역겨웠어요",
  "공황에 빠진": "공황에 빠졌어요",
  "스트레스 받는": "스트레스를 받았어요",
  충격받은: "충격받았어요",
  놀란: "놀랐어요",
  "아주 신나는": "아주 신났어요",
  "몹시 화가 난": "몹시 화가 났어요",
  들뜬: "들떴어요",
  "동기 부여된": "의욕이 솟았어요",
  "영감을 받은": "영감을 받았어요",
  "화가 치밀어 오른": "화가 치밀어 올랐어요",
  겁먹은: "겁먹었어요",
  화난: "화가 났어요",
  "기운이 넘치는": "기운이 넘쳤어요",
  짜증나는: "짜증이 났어요",
  거슬리는: "신경이 거슬렸어요",
  감동적인: "감동받았어요",
  안전한: "든든했어요",
};

/** 마음 이름 → 문장 끝. "뿌듯한" → "뿌듯했어요". 규칙에 안 맞으면 "○○ 마음이었어요" */
export function moodSentenceEnd(label: string): string {
  const l = label.trim();
  if (IRREGULAR[l]) return IRREGULAR[l];
  if (/하는$/.test(l)) return l.replace(/하는$/, "했어요");
  if (/있는$/.test(l)) return l.replace(/있는$/, "있었어요");
  if (/없는$/.test(l)) return l.replace(/없는$/, "없었어요");
  if (/한$/.test(l)) return l.replace(/한$/, "했어요");
  if (/운$/.test(l)) return l.replace(/운$/, "웠어요");
  if (/인$/.test(l)) return l.replace(/인$/, "이었어요");
  if (/짢은$/.test(l)) return l.replace(/은$/, "았어요");
  return `${l} 마음이었어요`;
}

/** 그날 한 활동 (차시 제목에서). 긴 대쉬로 나뉜 제목 → "똥피하기 게임 - 충돌 처리" */
export function activityName(title: string): string {
  const clean = title.replace(/[①-⑳]/g, "").replace(/\s+/g, " ").trim();
  const parts = clean.split(/\s*[\u2014\u2013]\s*|\s+-\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return clean || "정보 수업";
  const last = parts[parts.length - 1];
  // 뒤쪽이 물음(…까, …?)이면 앞쪽만
  if (/[?？]$|까$/.test(last)) return parts[0];
  return `${parts[0]} - ${last}`;
}

const DAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** "2026-10-14" → { short: "10월 14일", long: "10월 14일 수요일" } */
export function dateWords(date: string): { short: string; long: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!m) return { short: date, long: date };
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const short = `${Number(m[2])}월 ${Number(m[3])}일`;
  return { short, long: `${short} ${DAYS[d.getUTCDay()]}요일` };
}

/** 일기 첫 문장: "10월 14일, 똥피하기 게임 - 충돌 처리 시간에 나는 뿌듯했어요." */
export function diarySentence(line: DiaryLine): string {
  const when = dateWords(line.date).short;
  const what = activityName(line.title);
  if (!line.mood) return `${when}, ${what} 시간에 이렇게 돌아봤어요.`;
  return `${when}, ${what} 시간에 나는 ${moodSentenceEnd(line.mood.label)}.`;
}

/** 마음 날씨: 기분·기운으로 정한 날씨 (그림 대신 글자 기호) */
export function moodWeather(mood: DiaryMood): { icon: string; word: string } {
  if (mood.valence > 0) return mood.arousal > 0 ? { icon: "☀", word: "맑음" } : { icon: "⛅", word: "포근함" };
  return mood.arousal > 0 ? { icon: "⚡", word: "천둥" } : { icon: "☂", word: "비" };
}

/* ───────────── 나의 마음 동물 (규칙, AI 없음) ───────────── */

export interface MoodAnimal {
  key: string;
  emoji: string;
  /** 우리 반만의 오리지널 마음 요정 이름 (특정 캐릭터를 따라 하지 않음) */
  fairy: string;
  /** 미리 만든 요정 그림 (public/fairies, 학생 데이터 없이 동물·화풍만으로 생성) */
  image: string;
  name: string;
  nickname: string;
  cheer: string;
  /** 나만의 요정 카드 소품의 근거 한 줄 (fairy-card.ts, 본인만 봄) */
  basis?: string;
}

export const ANIMALS: Record<string, MoodAnimal> = {
  chick: { key: "chick", emoji: "🐥", fairy: "새싹두근 병아리요정", image: "/fairies/chick.webp", name: "병아리", nickname: "이제 막 첫발을 뗀 병아리", cheer: "시작한 것만으로도 멋져요. 다음 장이 더 기대돼요." },
  butterfly: { key: "butterfly", emoji: "🦋", fairy: "활짝날개 나비요정", image: "/fairies/butterfly.webp", name: "나비", nickname: "애벌레에서 날아오른 나비", cheer: "한 학기 동안 마음이 활짝 피었어요. 그 날개로 더 멀리 가요." },
  squirrel: { key: "squirrel", emoji: "🐿️", fairy: "통통반짝 다람쥐요정", image: "/fairies/squirrel.webp", name: "다람쥐", nickname: "통통 튀는 다람쥐", cheer: "여러 마음을 다 겪어 본 만큼 마음 근육이 단단해졌어요." },
  cat: { key: "cat", emoji: "🐱", fairy: "사르르섬세 고양이요정", image: "/fairies/cat.webp", name: "고양이", nickname: "마음결이 섬세한 고양이", cheer: "작은 변화도 알아채는 힘은 큰 장점이에요." },
  dolphin: { key: "dolphin", emoji: "🐬", fairy: "찰랑신나 돌고래요정", image: "/fairies/dolphin.webp", name: "돌고래", nickname: "신나게 헤엄친 돌고래", cheer: "그 밝은 에너지가 우리 반을 즐겁게 했어요." },
  panda: { key: "panda", emoji: "🐼", fairy: "말랑다정 판다요정", image: "/fairies/panda.webp", name: "판다", nickname: "느긋하고 다정한 판다", cheer: "편안한 마음으로 끝까지 해낸 것이 멋져요." },
  puppy: { key: "puppy", emoji: "🐶", fairy: "킁킁궁금 강아지요정", image: "/fairies/puppy.webp", name: "강아지", nickname: "호기심 많은 강아지", cheer: "궁금한 마음이 늘 앞으로 이끌었어요. 계속 킁킁 찾아봐요." },
  turtle: { key: "turtle", emoji: "🐢", fairy: "반짝꾸준 거북요정", image: "/fairies/turtle.webp", name: "거북", nickname: "꾸준한 거북", cheer: "흔들리지 않고 한 걸음씩, 그게 가장 큰 힘이에요." },
  koala: { key: "koala", emoji: "🐨", fairy: "포근차분 코알라요정", image: "/fairies/koala.webp", name: "코알라", nickname: "차분한 코알라", cheer: "조용하지만 단단하게 자기 자리를 지켰어요." },
  lion: { key: "lion", emoji: "🦁", fairy: "씩씩용기 꼬마사자요정", image: "/fairies/lion.webp", name: "사자", nickname: "힘든 날에도 나아간 꼬마 사자", cheer: "어려운 날에도 다시 일어선 용기가 빛나요." },
  hedgehog: { key: "hedgehog", emoji: "🦔", fairy: "보슬보슬 고슴도치요정", image: "/fairies/hedgehog.webp", name: "고슴도치", nickname: "조용히 버텨 낸 고슴도치", cheer: "힘든 날에도 끝까지 함께해 줘서 고마워요. 정말 잘했어요." },
};

/** 동물 고르는 규칙표 (위에서부터 처음 맞는 것). 보고·화면 설명에 그대로 쓴다 */
export const ANIMAL_RULES: { key: string; rule: string }[] = [
  { key: "chick", rule: "체크인이 3번 미만" },
  { key: "butterfly", rule: "뒤 절반 기분 평균이 앞 절반보다 1.5 이상 높음 (점점 밝아짐)" },
  { key: "squirrel", rule: "기분 오르내림(표준편차) 3 이상, 기운 평균 0 이상" },
  { key: "cat", rule: "기분 오르내림 3 이상, 기운 평균 0 미만" },
  { key: "dolphin", rule: "기분 평균 1.5 이상, 기운 평균 1 이상" },
  { key: "panda", rule: "기분 평균 1.5 이상, 기운 평균 1 미만" },
  { key: "puppy", rule: "기분 평균 0 이상, 기운 평균 1 이상" },
  { key: "turtle", rule: "기분 평균 0 이상, 오르내림 1.5 미만" },
  { key: "koala", rule: "기분 평균 0 이상 (그 밖)" },
  { key: "lion", rule: "기분 평균 0 미만, 기운 평균 0 이상" },
  { key: "hedgehog", rule: "기분 평균 0 미만, 기운 평균 0 미만" },
];

export interface MoodStats {
  n: number;
  valence: number;
  arousal: number;
  spread: number;
  growth: number;
}

export function moodStats(moods: { valence: number; arousal: number }[]): MoodStats {
  const n = moods.length;
  if (n === 0) return { n: 0, valence: 0, arousal: 0, spread: 0, growth: 0 };
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
  const vs = moods.map((m) => m.valence);
  const v = mean(vs);
  const spread = Math.sqrt(mean(vs.map((x) => (x - v) ** 2)));
  const cut = Math.ceil(n / 2);
  const growth = n >= 4 ? mean(vs.slice(cut)) - mean(vs.slice(0, cut)) : 0;
  return { n, valence: round1(v), arousal: round1(mean(moods.map((m) => m.arousal))), spread: round1(spread), growth: round1(growth) };
}

/** 체크인(날짜순) → 동물 열쇠 */
export function pickAnimal(s: MoodStats): string {
  if (s.n < 3) return "chick";
  if (s.growth >= 1.5) return "butterfly";
  if (s.spread >= 3) return s.arousal >= 0 ? "squirrel" : "cat";
  if (s.valence >= 1.5) return s.arousal >= 1 ? "dolphin" : "panda";
  if (s.valence >= 0) {
    if (s.arousal >= 1) return "puppy";
    return s.spread < 1.5 ? "turtle" : "koala";
  }
  return s.arousal >= 0 ? "lion" : "hedgehog";
}

/** 내 마음 동물 카드: 동물 + 내 숫자로 쓴 근거 3줄 */
export function animalCard(lines: DiaryLine[]) {
  const moods = [...lines].sort((a, b) => a.date.localeCompare(b.date)).filter((l) => l.mood);
  const stats = moodStats(moods.map((l) => l.mood!));
  const animal = ANIMALS[pickAnimal(stats)];
  const freq = new Map<string, number>();
  for (const l of moods) freq.set(l.mood!.label, (freq.get(l.mood!.label) ?? 0) + 1);
  const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
  const reasons: string[] = [];
  if (top) reasons.push(`체크인 ${stats.n}번 중 '${top[0]}' 마음을 ${top[1]}번 골랐어요.`);
  const turn = moods[Math.ceil(moods.length / 2)];
  const month = turn ? Number(turn.date.slice(5, 7)) : 0;
  if (stats.n >= 4) {
    if (stats.growth > 0.5) reasons.push(`${month}월부터 마음이 점점 밝아졌어요.`);
    else if (stats.growth < -0.5) reasons.push(`${month}월부터 지친 날도 있었지만 끝까지 체크인했어요.`);
    else reasons.push("처음부터 끝까지 마음이 고르게 이어졌어요.");
  }
  if (stats.n >= 3) {
    if (stats.spread >= 3) reasons.push("신나는 날, 힘든 날을 골고루 겪으며 마음을 살폈어요.");
    else if (stats.spread < 1.5) reasons.push("마음이 크게 흔들리지 않고 꾸준했어요.");
    else reasons.push(stats.arousal >= 1 ? "에너지가 넘치는 날이 많았어요." : "차분하게 수업에 머문 날이 많았어요.");
  } else {
    reasons.push("체크인이 쌓일수록 내 마음 동물이 더 또렷해져요.");
  }
  // 요정 이름은 학생마다 다르게 (내 마음 이름으로). 같은 반 겹침 표식은 라우트가 붙인다
  const fairy = fairyName(moods.map((l) => l.mood!), animal.key);
  return { ...animal, fairy, reasons: reasons.slice(0, 3), stats, power: fairyStats(stats) };
}

/** 우리 반 동물 분포: 5명 이상인 동물만 */
export function animalDistribution(byStudent: Map<string, { date: string; valence: number; arousal: number }[]>): { key: string; emoji: string; name: string; students: number }[] {
  const count = new Map<string, number>();
  for (const list of byStudent.values()) {
    const key = pickAnimal(moodStats([...list].sort((a, b) => a.date.localeCompare(b.date))));
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  return [...count.entries()]
    .filter(([, n]) => n >= MIN_CLASS_CELL)
    .sort((a, b) => b[1] - a[1])
    .map(([key, students]) => ({ key, emoji: ANIMALS[key].emoji, name: ANIMALS[key].name, students }));
}

/** 우리 반 집계에 넣을 좌석: 1~29번만 (30번 교사, 90번대 임시·테스트 제외) */
/* ───────────── 마음 요정 이름 (학생마다 다르게, 규칙만) ───────────── */

/** 꾸밈말 예외 (규칙으로 어색한 마음) */
const MODIFIER_FIX: Record<string, string> = {
  기쁜: "기쁨", 흥겨운: "흥겨움", 들뜬: "들뜸", 놀란: "놀람", 재미있는: "재미", 신나는: "신남", "아주 신나는": "신남",
  "기운이 넘치는": "기운", "영감을 받은": "영감", "동기 부여된": "의욕", 희망찬: "희망", "근심 걱정 없는": "홀가분",
  "속 편한": "편안", 편한: "편안", 안전한: "든든", "생각에 잠긴": "생각", 축복받은: "축복", 짜릿한: "짜릿",
};
/** 무거운 마음이 가장 많을 때는 마음 이름 대신 다독이는 꾸밈말 (이름에 아픈 낱말을 붙이지 않는다) */
const GENTLE = ["토닥", "꿋꿋", "포근", "다독", "말랑"];
/** 두 번째 마음의 결(기분·기운)에 따른 의성어·의태어 */
const MIMETIC: Record<"yellow" | "green" | "red" | "blue", string[]> = {
  yellow: ["반짝", "통통", "두근", "팡팡"],
  green: ["몽글", "사르르", "살랑", "포근"],
  red: ["콩닥", "씩씩", "후다닥", "우당탕"],
  blue: ["보슬", "소복", "촉촉", "토독"],
};

const hashOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** 마음 이름 → 꾸밈말. "뿌듯한" → "뿌듯", "실망스러운" → "실망". 기분이 0 미만이면 다독이는 말 */
export function moodModifier(label: string, valence: number): string {
  if (valence < 0) return GENTLE[hashOf(label) % GENTLE.length];
  const l = label.trim();
  if (MODIFIER_FIX[l]) return MODIFIER_FIX[l];
  const last = l.split(" ").pop() ?? l;
  if (MODIFIER_FIX[last]) return MODIFIER_FIX[last];
  for (const [end, cut] of [["스러운", 3], ["로운", 2], ["하는", 2], ["적인", 2], ["한", 1]] as const) {
    if (last.endsWith(end) && last.length > cut) return last.slice(0, -cut);
  }
  return last.replace(/[운는은인]$/, "") || last;
}

function quadrant(valence: number, arousal: number): keyof typeof MIMETIC {
  if (valence >= 0) return arousal >= 0 ? "yellow" : "green";
  return arousal >= 0 ? "red" : "blue";
}

/** 요정 이름: [가장 많이 고른 마음 꾸밈말] [두 번째 마음 결의 의태어] [동물]요정 */
export function fairyName(moods: { label: string; valence: number; arousal: number }[], animalKey: string): string {
  const animal = ANIMALS[animalKey] ?? ANIMALS.chick;
  const freq = new Map<string, { n: number; valence: number; arousal: number }>();
  for (const m of moods) {
    const f = freq.get(m.label) ?? { n: 0, valence: m.valence, arousal: m.arousal };
    f.n += 1;
    freq.set(m.label, f);
  }
  const ranked = [...freq.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
  if (ranked.length === 0) return `새싹 반짝 ${animal.name}요정`;
  const [topLabel, top] = ranked[0];
  const [secondLabel, second] = ranked[1] ?? ranked[0];
  const words = MIMETIC[quadrant(second.valence, second.arousal)];
  return `${moodModifier(topLabel, top.valence)} ${words[hashOf(secondLabel) % words.length]} ${animal.name}요정`;
}

/** 같은 반에서 이름이 겹치면 끝에 붙이는 작은 표식 (학번 순서로, 학번은 밖으로 안 나간다) */
const MARKS = ["", " ✦", " ♡", " ✧", " ☆", " ❀", " ♪", " ☁", " ✿"];
export function distinctName(myId: string, names: Map<string, string>): string {
  const mine = names.get(myId) ?? "";
  const same = [...names.entries()].filter(([, n]) => n === mine).map(([id]) => id).sort();
  const rank = Math.max(0, same.indexOf(myId));
  return `${mine}${MARKS[rank % MARKS.length]}`;
}

/** 집계에서 빼는 학번 (전출생, 12/27 교사) */
const EXCLUDED_IDS = new Set(["10410"]);

export function isClassmateSeat(studentId: string): boolean {
  const seat = Number(String(studentId).slice(-2));
  return /^\d{5}$/.test(String(studentId)) && seat >= 1 && seat <= 29 && !EXCLUDED_IDS.has(String(studentId));
}

/** 무거운 마음(기분 0 미만)이었던 날에 붙이는 다정한 한 줄. 정해진 문구 중 날짜로 고른다 (평가 말투 없음) */
const COMFORT = [
  "이날 마음을 솔직하게 적어 줘서 고마워요. 잘 지나왔어요.",
  "무거운 날에도 마음을 꺼내 놓았네요. 그것만으로도 충분해요.",
  "그날의 너에게 따뜻한 담요를 덮어 주고 싶어요.",
  "힘든 마음도 소중한 내 마음이에요. 잘 버텨 줘서 고마워요.",
];
export function comfortLine(line: DiaryLine): string | null {
  if (!line.mood || line.mood.valence >= 0) return null;
  const n = [...line.date].reduce((s, c) => s + c.charCodeAt(0), 0);
  return COMFORT[n % COMFORT.length];
}

/** 마음 요정 카드 능력치 (0~100): 밝음(기분 평균), 기운(기운 평균), 꾸준함(체크인 수와 흔들림) */
export function fairyStats(s: MoodStats): { bright: number; energy: number; steady: number } {
  const pct = (x: number) => Math.max(5, Math.min(100, Math.round(((x + 5) / 10) * 100)));
  const steady = Math.max(5, Math.min(100, Math.round(Math.min(s.n, 30) * 2 + Math.max(0, 40 - s.spread * 10))));
  return { bright: pct(s.valence), energy: pct(s.arousal), steady };
}

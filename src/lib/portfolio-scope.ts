/**
 * 돌아보기(portfolio)·마음일기(mood-report)가 어느 세션을 모을지 정하는 순수 함수 (12/24 정보 성찰 차시).
 *
 * scope 가 없으면 지금까지처럼 마음 톡톡 세션만 본다(화2기·목2기 동작 그대로).
 * scope "regular" 는 정보 정규 반(분반 열쇠 없음) 세션을 본다. 이때는
 *  - 돌아보기: portfolioSections 에 적은 통만, 리허설 제외, 지금 수업 날짜까지
 *  - 코드·게임 HTML 칸은 뺀다 (제출 코드·바이브 코드·HTML 키, 그리고 코드처럼 보이는 답)
 *  - 마음일기: 체크인을 수업 묶음(portfolioSections 의 heading)별로 모아 평균을 낸다
 */
import type { ClassSession } from "./types";

export type PortfolioScope = "regular" | undefined;
export type PortfolioSection = { activityId: string; heading: string; subhead: string };

/** 돌아보기에 모을 세션인가 (지금 세션 current, 이름표 sections) */
export function isPortfolioSession(
  s: ClassSession,
  current: ClassSession | undefined,
  sections: PortfolioSection[],
  scope: PortfolioScope,
): boolean {
  const activityId = s.activity?.activityId ?? "";
  if (!activityId) return false;
  if (activityId.includes("__rehearsal") || activityId.includes("::")) return false;
  if (activityId === (current?.activity?.activityId ?? "")) return false;
  if (scope === "regular") {
    if (s.groupKey || s.rehearsal) return false;
    if (s.date > (current?.date ?? "")) return false;
    return sections.some((x) => x.activityId === activityId);
  }
  // 마음 톡톡 (예전 그대로)
  if (!String(s.title ?? "").includes("마음 톡톡")) return false;
  if (sections.length > 0) {
    if (s.groupKey !== current?.groupKey || s.rehearsal || s.date > (current?.date ?? "")) return false;
    if (!sections.some((x) => x.activityId === activityId)) return false;
  }
  return true;
}

/** 정보: 코드를 붙여 넣는 칸 (제출 코드, 바이브 코드, 게임 HTML, 코드 확인, 터틀 실습, 스마트폰 자가진단) */
const REGULAR_SKIP_KEY = /(_submit|_vibe|_html|_check)$|^(apply_|poke_|sc_q)/;

/** 코드처럼 보이는 답 (링크 칸에 코드를 붙여 넣은 경우 등) */
export function looksLikeCode(value: string): boolean {
  return /<html|<!doctype|<script|\bdef\s+\w+\(|^\s*import\s|\bbasic\.|\binput\.on|\bturtle\.|while True|function\s*\w*\s*\(|=>\s*\{/im.test(value);
}

/** 돌아보기에서 뺄 답인가. 마음 톡톡(scope 없음)은 아무것도 빼지 않는다 */
export function skipPortfolioAnswer(key: string, value: string, scope: PortfolioScope): boolean {
  if (scope !== "regular") return false;
  return REGULAR_SKIP_KEY.test(key) || looksLikeCode(value);
}

/** 마음일기에 넣을 세션인가 */
export function isMoodSession(s: ClassSession, scope: PortfolioScope): boolean {
  if (scope === "regular") return !s.groupKey && !s.rehearsal && Number(s.classNo) >= 1;
  return String(s.title ?? "").includes("마음 톡톡");
}

export interface MoodTrendPoint {
  lessonNo: number;
  title: string;
  date: string;
  moodLabel: string;
  valence: number;
  arousal: number;
  color: string;
  reason: string;
  /** 묶음 이름 (정보). 있으면 화면이 회기 번호 대신 이것을 쓴다 */
  label?: string;
  /** 묶음에 든 체크인 수 */
  times?: number;
}

/**
 * 체크인을 수업 묶음별로 모은다. 같은 heading 의 통은 한 묶음이다.
 * 활동 통이 없는 세션(1차시 오리엔테이션)은 첫 묶음에, 지금 수업은 맨 끝 「오늘」에 넣는다.
 * 묶음 안 기분 이름은 가장 많이 고른 것(같으면 나중 것), 기분·기운은 평균(소수 한 자리).
 */
export function groupMoodByUnit(
  points: (MoodTrendPoint & { activityId: string })[],
  sections: PortfolioSection[],
  currentActivityId: string,
): MoodTrendPoint[] {
  const headings = [...new Set(sections.map((x) => x.heading))];
  const units = [...headings, "오늘"];
  const unitOf = (activityId: string): number => {
    if (currentActivityId && activityId === currentActivityId) return units.length - 1;
    if (!activityId) return 0;
    const section = sections.find((x) => x.activityId === activityId);
    return section ? headings.indexOf(section.heading) : -1;
  };
  const buckets = new Map<number, (MoodTrendPoint & { activityId: string })[]>();
  for (const p of points) {
    const unit = unitOf(p.activityId);
    if (unit < 0) continue;
    const list = buckets.get(unit) ?? [];
    list.push(p);
    buckets.set(unit, list);
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  const out: MoodTrendPoint[] = [];
  for (const unit of [...buckets.keys()].sort((a, b) => a - b)) {
    const list = (buckets.get(unit) ?? []).slice().sort((a, b) => a.date.localeCompare(b.date) || a.lessonNo - b.lessonNo);
    const freq = new Map<string, number>();
    for (const p of list) freq.set(p.moodLabel, (freq.get(p.moodLabel) ?? 0) + 1);
    const top = Math.max(...freq.values());
    const pick = [...list].reverse().find((p) => freq.get(p.moodLabel) === top) ?? list[list.length - 1];
    const reasons = list.map((p) => p.reason).filter(Boolean).slice(-3);
    out.push({
      lessonNo: unit + 1,
      title: units[unit],
      date: list[0].date,
      moodLabel: pick.moodLabel,
      valence: round(list.reduce((s, p) => s + p.valence, 0) / list.length),
      arousal: round(list.reduce((s, p) => s + p.arousal, 0) / list.length),
      color: pick.color,
      reason: reasons.join(" / "),
      label: units[unit],
      times: list.length,
    });
  }
  return out;
}

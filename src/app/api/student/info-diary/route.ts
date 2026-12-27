import { fail, guard, ok } from "@/lib/api";
import {
  getFairyCard,
  getSession,
  listAllSessions,
  listMoodEntriesByClass,
  listMoodEntriesByStudent,
  listReflectionsByStudent,
} from "@/lib/db";
import { checkCrisis } from "@/lib/emotion-lens";
import { propPhrase } from "@/lib/fairy-card";
import {
  ANIMALS,
  animalDistribution,
  buildDiary,
  distinctName,
  fairyName,
  moodStats,
  pickAnimal,
  groupLines,
  isClassmateSeat,
  type ClassMoodCounts,
  type DiaryLine,
} from "@/lib/info-diary";
import { getMood, moodCellStyle } from "@/lib/mood";
import { readStudentSession } from "@/lib/session";
import type { ClassSession } from "@/lib/types";

/**
 * 「나의 정보 일기」 (정보 12/28). lib/info-diary.ts 참고.
 *
 * ## 프라이버시
 * - 일기는 **본인 것만**: 학번으로 본인 마음 체크인·성찰만 읽는다. 마음 이유는 본인 화면에만.
 * - 우리 반 친구들의 마음은 **감정 라벨을 센 숫자만** 내려보낸다. 이름·학번·이유·성찰 원문·개인별 기록은 없다.
 *   같은 반 정규 세션, 1~29번 좌석만 센다. 한 칸 응답이 5명 미만이면 숫자를 숨긴다(lib 의 MIN_CLASS_CELL).
 * - 이 라우트는 AI 를 부르지 않는다. AI 총평은 기존 마음일기(/api/student/mood-report, 라벨·숫자만)를 쓴다.
 */
export async function GET() {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");
    const current = await getSession(me.sessionId);
    if (!current) return fail("session_expired");

    const [moods, reflections, sessions, classMoods, card] = await Promise.all([
      listMoodEntriesByStudent(me.studentId),
      listReflectionsByStudent(me.studentId),
      listAllSessions(),
      listMoodEntriesByClass(Number(me.classNo)),
      getFairyCard(me.studentId).catch(() => null),
    ]);
    const sections = current.activity?.portfolioSections ?? [];
    const today = current.date ?? "";

    // 정보 정규 반 세션, 오늘까지 (리허설·분반 제외)
    const inScope = (s: ClassSession | undefined): s is ClassSession =>
      Boolean(s && !s.groupKey && !s.rehearsal && Number(s.classNo) >= 1 && (s.date ?? "") <= today);
    const sessionById = new Map(sessions.map((s) => [s.id, s]));

    /* ── 본인 일기: 체크인이나 성찰이 있는 차시마다 한 칸. 한 건도 빼지 않는다 ── */
    const lineBySession = new Map<string, DiaryLine>();
    const lineOf = (s: ClassSession): DiaryLine => {
      const found = lineBySession.get(s.id);
      if (found) return found;
      const line: DiaryLine = {
        sessionId: s.id,
        date: s.date ?? "",
        lessonNo: s.lessonNo ?? 0,
        title: String(s.title ?? ""),
        activityId: String(s.activity?.activityId ?? ""),
        mood: null,
        reflection: [],
      };
      lineBySession.set(s.id, line);
      return line;
    };
    // 같은 차시에 체크인이 둘이면 나중 것 (listMoodEntriesByStudent 는 최신순)
    for (const m of moods) {
      const s = sessionById.get(m.sessionId);
      if (!inScope(s)) continue;
      const line = lineOf(s);
      if (line.mood) continue;
      const option = getMood(m.mood);
      line.mood = {
        label: option?.label ?? m.mood,
        color: option ? moodCellStyle(option).background : "#cccccc",
        valence: m.valence ?? 0,
        arousal: m.arousal ?? 0,
        reason: String(m.reason ?? "").trim(),
      };
    }
    for (const r of reflections) {
      const s = sessionById.get(r.sessionId);
      if (!inScope(s)) continue;
      const answers = (r.answers ?? []).map((a) => String(a ?? "").trim()).filter(Boolean);
      if (answers.length === 0) continue;
      lineOf(s).reflection = answers;
    }

    /* ── 우리 반 집계: 라벨 횟수와 응답한 학생 수만 ── */
    const classSessions = sessions
      .filter((s) => inScope(s) && Number(s.classNo) === Number(me.classNo))
      .map((s) => ({ sessionId: s.id, date: s.date ?? "", lessonNo: s.lessonNo ?? 0, title: "", activityId: String(s.activity?.activityId ?? ""), mood: null, reflection: [] }));
    const unitOfSession = new Map<string, string>();
    for (const u of groupLines(classSessions, sections)) for (const l of u.lines) unitOfSession.set(l.sessionId, u.heading);
    // 학번은 여기서 학생 수를 세는 데만 쓰고 밖으로 내보내지 않는다
    const counts: ClassMoodCounts = { overall: {}, students: 0, byUnit: {} };
    const everyone = new Set<string>();
    const who = new Map<string, Set<string>>(); // "heading|label", "|label", "heading|" → 학번 모음
    const add = (key: string, studentId: string) => {
      const set = who.get(key) ?? new Set<string>();
      set.add(studentId);
      who.set(key, set);
    };
    // 우리 반 동물 분포: 친구마다 동물을 정해 세기만 한다 (같은 차시 둘이면 하나만)
    const animalMoods = new Map<string, { date: string; label: string; valence: number; arousal: number }[]>();
    const seen = new Set<string>();
    for (const m of classMoods) {
      if (!isClassmateSeat(m.studentId)) continue;
      const heading = unitOfSession.get(m.sessionId);
      if (!heading) continue;
      if (!seen.has(`${m.studentId}|${m.sessionId}`)) {
        seen.add(`${m.studentId}|${m.sessionId}`);
        const list = animalMoods.get(m.studentId) ?? [];
        list.push({ date: m.date ?? "", label: getMood(m.mood)?.label ?? m.mood, valence: m.valence ?? 0, arousal: m.arousal ?? 0 });
        animalMoods.set(m.studentId, list);
      }
      const label = getMood(m.mood)?.label ?? m.mood;
      everyone.add(m.studentId);
      const all = (counts.overall[label] ??= { times: 0, students: 0 });
      all.times += 1;
      add(`|${label}`, m.studentId);
      const unit = (counts.byUnit[heading] ??= { labels: {}, students: 0 });
      const cell = (unit.labels[label] ??= { times: 0, students: 0 });
      cell.times += 1;
      add(`${heading}|${label}`, m.studentId);
      add(`${heading}|`, m.studentId);
    }
    counts.students = everyone.size;
    for (const [label, c] of Object.entries(counts.overall)) c.students = who.get(`|${label}`)?.size ?? 0;
    for (const [heading, unit] of Object.entries(counts.byUnit)) {
      unit.students = who.get(`${heading}|`)?.size ?? 0;
      for (const [label, c] of Object.entries(unit.labels)) c.students = who.get(`${heading}|${label}`)?.size ?? 0;
    }

    const diary = buildDiary([...lineBySession.values()], sections, counts, checkCrisis, animalDistribution(animalMoods));

    // 요정 이름이 같은 반 친구와 겹치면 끝에 작은 표식 (친구 이름·학번은 내보내지 않는다)
    const names = new Map<string, string>();
    for (const [id, list] of animalMoods) {
      const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
      names.set(id, fairyName(sorted, pickAnimal(moodStats(sorted))));
    }
    // 나만의 요정 카드(내 활동 소품 그림)가 있으면 그 그림의 동물로 맞춘다. 그린 뒤 체크인이 늘어 동물이 바뀌어도 그림과 이름이 어긋나지 않게
    let basis = "";
    if (card && ANIMALS[card.animal] && card.image) {
      const a = ANIMALS[card.animal];
      const myMoods = diary.units.flatMap((u) => u.lines).filter((l) => l.mood).sort((x, y) => x.date.localeCompare(y.date)).map((l) => l.mood!);
      diary.animal = { ...diary.animal, ...a, image: card.image, fairy: fairyName(myMoods, card.animal) };
      basis = String(card.basis ?? "");
    }
    names.set(me.studentId, diary.animal.fairy);
    diary.animal.fairy = distinctName(me.studentId, names);
    if (card && ANIMALS[card.animal] && card.image) {
      const phrase = propPhrase(card.props ?? []);
      if (phrase) diary.animal.fairy = `${phrase} ${diary.animal.fairy}`;
    }
    diary.animal = { ...diary.animal, basis };
    return ok({ diary, name: String(me.name ?? "") });
  });
}

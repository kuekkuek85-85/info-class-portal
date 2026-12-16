import { fail, guard, ok } from "@/lib/api";
import { isTeacherSeat } from "@/lib/class-rank";
import { listAttendance, listFeedbacksFor, studentNameMap } from "@/lib/db";
import { CANDIDATE_CLASSES, candidatesOfClasses } from "@/lib/cross-class-candidates";
import { displayName } from "@/lib/gallery";
import { classLeaderboard } from "@/lib/practice-leaderboard";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";
import { TEACHER_AUTHOR_ID } from "@/lib/types";

/**
 * 반대항전 실시간 플레이 현황 (39차, 교사 전용, 12/16 교사: "게임별, 반별, 학생별 어떤 게임에 접속해서 하고 있는지").
 * 새 저장 위치 없이 학생·게임마다 하나인 artifactFeedbacks 문서의 openedAt(연 시각)·plays(판수)·lastScore·
 * practiceBest 를 읽는다. 「지금」 = 최근 LIVE_MS 안에 열었거나 점수가 온 게임.
 *
 * GET ?sessionId= - 학생별(그 세션 출석 기준, 안 연 학생도), 게임별(1~4반 대표 게임), 반별(반대항 점수·참여 수)
 */
const ACTIVITY_ID = "game-upgrade";
const LIVE_MS = 5 * 60 * 1000;

export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;
    const sessionId = new URL(request.url).searchParams.get("sessionId") ?? "";
    if (!sessionId) return fail("invalid_input");

    const now = Date.now();
    const candidates = await candidatesOfClasses(ACTIVITY_ID, CANDIDATE_CLASSES);
    const byId = new Map(candidates.map((row) => [row.artifact.id, row]));
    const rows = (await listFeedbacksFor([...byId.keys()])).filter((row) => row.authorId !== TEACHER_AUTHOR_ID);
    const attendance = await listAttendance(sessionId);
    const names = await studentNameMap([...new Set([...attendance.map((a) => a.studentId), ...rows.map((r) => r.authorId)])]);
    const nameOf = (id: string) => (isTeacherSeat(id) ? "선생님" : displayName(names.get(id)));
    const classOf = (id: string) => Number(names.get(id)?.classNo ?? id.slice(1, 3)) || 0;
    const titleOf = (artifactId: string) => {
      const game = byId.get(artifactId);
      return `1-${game?.classKey ?? "?"} ${game?.title ?? "게임"}`;
    };
    const lastOf = (row: (typeof rows)[number]) => Math.max(row.openedAt ?? 0, row.lastScoreAt ?? 0, row.playedAt ?? 0);

    // 학생별 - 이 세션 출석 학생 전부 (게임을 안 연 학생도)
    const students = [...new Set(attendance.map((a) => a.studentId))].sort().map((studentId) => {
      const mine = rows.filter((row) => row.authorId === studentId);
      const latest = [...mine].sort((a, b) => lastOf(b) - lastOf(a))[0];
      const lastAt = latest ? lastOf(latest) : 0;
      return {
        studentId,
        name: nameOf(studentId),
        now: latest && now - lastAt < LIVE_MS ? titleOf(latest.artifactId) : "",
        game: latest ? titleOf(latest.artifactId) : "",
        plays: latest?.plays ?? 0,
        lastScore: latest?.lastScore ?? null,
        best: typeof latest?.practiceBest === "number" ? latest.practiceBest : null,
        lastAt,
        gamesTried: mine.length,
        totalPlays: mine.reduce((sum, row) => sum + (row.plays ?? 0), 0),
      };
    });

    // 게임별 - 1~4반 대표 게임 전체
    const games = candidates.map((game) => {
      const mine = rows.filter((row) => row.artifactId === game.artifact.id && row.authorId !== game.artifact.studentId);
      const top = mine
        .filter((row) => typeof row.practiceBest === "number")
        .sort((a, b) => (b.practiceBest ?? 0) - (a.practiceBest ?? 0))[0];
      return {
        artifactId: game.artifact.id,
        hasHtml: Boolean((game.artifact.answers?.gu36_html ?? "").trim()),
        hidden: game.artifact.hidden === true,
        title: titleOf(game.artifact.id),
        playingNow: mine.filter((row) => now - lastOf(row) < LIVE_MS).length,
        players: mine.length,
        plays: mine.reduce((sum, row) => sum + (row.plays ?? 0), 0),
        best: top?.practiceBest ?? null,
        bestBy: top ? `1-${classOf(top.authorId)} ${nameOf(top.authorId)}` : "",
      };
    });

    // 반별 - 학급 총합 + 참여 학생 수(대표 게임을 하나라도 연 학생). 30번(선생님)은 반별에서 뺀다 (12/16 교사)
    const ranking = await classLeaderboard(candidates.map((row) => ({ artifactId: row.artifact.id, ownerId: row.artifact.studentId })));
    const classes = ranking.map((row) => {
      const players = new Set(rows.filter((r) => classOf(r.authorId) === row.classNo && Number(r.authorId.slice(-2)) < 90 && !isTeacherSeat(r.authorId)).map((r) => r.authorId));
      const live = new Set(
        rows.filter((r) => classOf(r.authorId) === row.classNo && now - lastOf(r) < LIVE_MS && !isTeacherSeat(r.authorId)).map((r) => r.authorId),
      );
      return { ...row, players: players.size, playingNow: live.size };
    });

    return ok({ students, games, classes, liveMinutes: LIVE_MS / 60000, at: now });
  });
}

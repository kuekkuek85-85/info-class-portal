import { fail, guard, ok, readJson } from "@/lib/api";
import {
  addLateRelayStudents,
  autoAdvanceStaleRelayTurns,
  getSession,
  listAttendance,
  listRelayGroups,
  relayPresentIds,
  removeRelayMember,
  setupRelayGroups,
  skipRelayTurn,
  studentNameMap,
  updateSession,
} from "@/lib/db";
import { activityIdFor, displayName } from "@/lib/gallery";
import { currentDrawer } from "@/lib/relay";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";
import type { WorksheetQuestion } from "@/lib/types";

/**
 * 릴레이 그림 - 교사용. GET 은 모든 모둠 상태(제어·관찰), POST 는 동작:
 *  · setup   { groups } - 지금 릴레이 화면에 있는 출석 학생을 랜덤 N모둠으로 나눈다(기존 모둠 덮음).
 *  · skip    { groupNo } - 그 모둠의 현재 턴을 건너뛴다.
 *  · addLate {} - 릴레이 화면에 있지만 모둠이 없는 학생을 가장 작은 모둠 맨 뒤에 넣는다.
 *  · remove  { groupNo, studentId } - 아직 차례가 안 온 학생을 모둠에서 뺀다(지금 차례면 건너뛰기).
 *  · reveal  { reveal, force } - 모든 모둠 그림을 학생에게 공개(또는 잠금). 완성 전 공개는 force 필요.
 *
 * 이름·학번은 이 학교 안 협력 활동이라 모둠·턴 표시에 쓴다(감정 글이 아니다). Gemini 미사용.
 */

const MIN_GROUPS = 2;
const MAX_GROUPS = 10;

export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;
    const sessionId = (new URL(request.url).searchParams.get("sessionId") ?? "").trim();
    if (!sessionId) return fail("invalid_input");
    const session = await getSession(sessionId);
    if (!session) return fail("not_found");

    const present = await relayPresentIds(sessionId);

    // 멈춘 턴 자동 넘김. 대시보드가 폴링할 때도 모든 모둠의 만료 턴을 넘긴다.
    const turnSeconds = Math.max(0, Math.floor(session.activity?.relayTurnSeconds ?? 0));
    await autoAdvanceStaleRelayTurns(sessionId, turnSeconds, present);

    const groups = await listRelayGroups(sessionId);
    const assigned = new Set(groups.flatMap((g) => g.members));
    const unassignedIds = [...present].filter((id) => !assigned.has(id)).sort();
    const names = unassignedIds.length > 0 ? await studentNameMap(unassignedIds) : new Map();

    return ok({
      reveal: session.relayReveal === true,
      presentCount: present.size,
      unassignedPresent: unassignedIds.map((id) => ({
        studentId: id,
        name: displayName(names.get(id)),
      })),
      groups: groups.map((g) => ({
        groupNo: g.groupNo,
        topic: g.topic,
        members: g.members,
        memberNames: g.memberNames,
        memberPresent: g.members.map((id) => present.has(id)),
        turnIndex: g.turnIndex,
        status: g.status,
        image: g.image,
        currentDrawerName:
          currentDrawer(g) !== null ? (g.memberNames[g.turnIndex] ?? "다음 사람") : "",
      })),
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const body = await readJson<{
      sessionId?: string;
      action?: string;
      groups?: number;
      groupNo?: number;
      studentId?: string;
      reveal?: boolean;
      force?: boolean;
    }>(request);
    const sessionId = (body?.sessionId ?? "").trim();
    if (!sessionId) return fail("invalid_input");
    const session = await getSession(sessionId);
    if (!session) return fail("not_found");

    if (body?.action === "setup") {
      const activityId = activityIdFor(session);
      if (!activityId) return fail("invalid_input", "이 수업에는 활동이 없습니다.");
      const count = Math.max(MIN_GROUPS, Math.min(MAX_GROUPS, Math.trunc(body?.groups ?? 4)));

      // 출석 학생 가운데 지금 릴레이 화면에 들어와 있는 학생만 모둠에 넣는다.
      const [attend, present] = await Promise.all([
        listAttendance(sessionId),
        relayPresentIds(sessionId),
      ]);
      if (present.size === 0) {
        return fail("invalid_input", "학생들이 릴레이 화면에 들어온 뒤 눌러 주세요.");
      }
      const studentIds = [...new Set(attend.map((a) => a.studentId))].filter((id) => present.has(id));
      if (studentIds.length < 2) {
        return fail(
          "invalid_input",
          "릴레이 화면에 들어온 학생이 아직 적어요. 학생들이 들어온 뒤 나눠 주세요.",
        );
      }
      const names = await studentNameMap(studentIds);

      const question = (session.activity?.worksheet ?? []).find(
        (q: WorksheetQuestion) => q.kind === "relay_draw",
      );
      const topics = question?.relayTopics ?? [];

      // 모둠 생성, 세대 올리기, 공개 잠금을 한 트랜잭션으로 처리한다.
      const made = await setupRelayGroups({
        sessionId,
        classNo: session.classNo,
        activityId,
        studentIds,
        nameOf: (id) => displayName(names.get(id)),
        groupCount: count,
        topics,
      });
      return ok({ groups: made.groups, students: studentIds.length, generation: made.generation });
    }

    if (body?.action === "skip") {
      const groupNo = Math.trunc(body?.groupNo ?? 0);
      if (groupNo < 1) return fail("invalid_input");
      const done = await skipRelayTurn(sessionId, groupNo);
      return ok({ skipped: done });
    }

    if (body?.action === "addLate") {
      const present = await relayPresentIds(sessionId);
      const groups = await listRelayGroups(sessionId);
      if (groups.length === 0) return fail("invalid_input", "먼저 모둠을 나눠 주세요.");
      const assigned = new Set(groups.flatMap((g) => g.members));
      const ids = [...present].filter((id) => !assigned.has(id)).sort();
      if (ids.length === 0) return ok({ added: 0 });
      const names = await studentNameMap(ids);
      const added = await addLateRelayStudents(sessionId, ids, (id) => displayName(names.get(id)));
      return ok({ added });
    }

    if (body?.action === "remove") {
      const groupNo = Math.trunc(body?.groupNo ?? 0);
      const studentId = (body?.studentId ?? "").trim();
      if (groupNo < 1 || !studentId) return fail("invalid_input");
      const result = await removeRelayMember(sessionId, groupNo, studentId);
      if (!result.ok) {
        return fail(
          "invalid_input",
          result.reason === "already_drew"
            ? "이미 그린 학생은 뺄 수 없어요."
            : "그 학생을 모둠에서 찾지 못했어요.",
        );
      }
      return ok({ removed: true });
    }

    if (body?.action === "reveal") {
      const reveal = body?.reveal === true;
      if (reveal && body?.force !== true) {
        const groups = await listRelayGroups(sessionId);
        if (groups.some((g) => g.status !== "done")) {
          return fail("invalid_input", "아직 그리는 중인 모둠이 있어요.");
        }
      }
      await updateSession(sessionId, { relayReveal: reveal });
      return ok({ reveal });
    }

    return fail("invalid_input", "모르는 동작입니다.");
  });
}

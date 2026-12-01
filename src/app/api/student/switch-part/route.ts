import { fail, guard, ok, readJson } from "@/lib/api";
import {
  carryOverSubmitStage,
  getSession,
  isSessionClosed,
  recordAttendance,
  setSessionStatus,
} from "@/lib/db";
import { activityIdFor } from "@/lib/gallery";
import { createStudentSession, readStudentSession } from "@/lib/session";

/**
 * 보충 세션의 part 바꾸기 (types.ts partSessions).
 *
 * 세션 하나에는 활동 통이 하나뿐이라, 리포트 ①(career-plan)과 2부(digital-ethics)를 한 코드로 하려면
 * part 마다 세션 문서를 두고 학생 쿠키가 가리키는 세션을 바꾼다. 답은 그 part 세션의 활동 통에 쌓이므로
 * 채점·작품 목록은 원래 차시와 같은 문서를 읽는다.
 *
 *  · 지금 세션의 partSessions 에 들어 있는 세션으로만 옮길 수 있다(다른 수업으로 새지 않게).
 *  · 옮겨 간 세션이 아직 시작 전이면 그때 시작 상태로 올린다(confirm 과 같은 규칙).
 *  · 출석을 옮겨 간 세션에도 남긴다 - 교사가 그 part 세션 대시보드에서 검토 줄을 본다.
 */
export async function POST(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");
    const current = await getSession(me.sessionId);
    if (!current) return fail("session_expired");

    const body = await readJson<{ sessionId?: string }>(request);
    const targetId = String(body?.sessionId ?? "");
    if (!(current.partSessions ?? []).some((p) => p.sessionId === targetId)) {
      return fail("invalid_input", "이 수업에서 고를 수 있는 part 가 아니에요.");
    }
    if (targetId === current.id) return ok({ sessionId: targetId });

    const target = await getSession(targetId);
    if (!target) return fail("session_expired", "그 part 는 지금 열려 있지 않아요.");
    // 지금 세션이 열려 있으면, 시작 전이거나 종료됐던 다른 part 는 여기서 연다(교사가 하루에 여러 번 여닫는다)
    if (isSessionClosed(current)) return fail("session_expired");
    if (target.status !== "active") await setSessionStatus(target.id, "active");
    else if (isSessionClosed(target)) return fail("session_expired", "그 part 는 지금 열려 있지 않아요.");

    await recordAttendance({
      studentId: me.studentId,
      sessionId: target.id,
      classNo: target.classNo,
      date: target.date,
      joinedAt: Date.now(),
    });
    const activityId = activityIdFor(target);
    if (activityId && (target.activity?.worksheet ?? []).some((q) => q.kind === "submit")) {
      await carryOverSubmitStage(target.id, me.studentId, activityId);
    }
    await createStudentSession({ ...me, classNo: target.classNo, sessionId: target.id });
    return ok({ sessionId: target.id });
  });
}

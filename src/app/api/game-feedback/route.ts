import { deviceKey, fail, guard, ok, rateLimit, readJson } from "@/lib/api";
import { canEdit, cleanFeedback, FEEDBACK_PER_GAME, GAME_IDS } from "@/lib/game-feedback";
import {
  countMyGameFeedback,
  createGameFeedback,
  deleteGameFeedback,
  getGameFeedback,
  listGameFeedback,
  updateGameFeedback,
} from "@/lib/game-feedback-db";
import { readStudentSession, readTeacherSession } from "@/lib/session";

/**
 * 게임 모음(/games) 게임별 피드백 댓글.
 *
 *  GET    → 모든 댓글(최신순) + 나(학번 / 교사 여부). 보기는 로그인 없이도 된다
 *  POST   { gameId, text }  → 학생만. 학번은 학생 쿠키에서(클라가 보낸 값은 쓰지 않는다)
 *  PATCH  { id, text }      → 자기 댓글만
 *  DELETE ?id=              → 자기 댓글, 또는 교사(아무 댓글)
 *
 * 화면에는 학번만 보인다(이름은 저장도 하지 않는다).
 */

export async function GET() {
  return guard(async () => {
    const [rows, me, teacher] = await Promise.all([listGameFeedback(), readStudentSession(), readTeacherSession()]);
    return ok({
      me: me?.studentId ?? null,
      teacher: Boolean(teacher),
      comments: rows
        .filter((r) => GAME_IDS.has(r.gameId))
        .map((r) => ({
          id: r.id,
          gameId: r.gameId,
          studentId: r.studentId,
          text: r.text,
          createdAt: r.createdAt,
          edited: r.updatedAt > r.createdAt + 1000,
        })),
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired", "수업 코드로 들어온 뒤에 쓸 수 있어요.");
    if (!rateLimit(await deviceKey("gamefeedback"), 10, 10 * 60_000)) {
      return fail("too_many_attempts", "조금 뒤에 다시 써 주세요.");
    }
    const body = await readJson<{ gameId?: string; text?: string }>(request);
    const gameId = String(body?.gameId ?? "");
    if (!GAME_IDS.has(gameId)) return fail("invalid_input");
    const cleaned = cleanFeedback(body?.text);
    if ("error" in cleaned) return fail("invalid_input", cleaned.error);
    if ((await countMyGameFeedback(gameId, me.studentId)) >= FEEDBACK_PER_GAME) {
      return fail("invalid_input", `한 게임에 ${FEEDBACK_PER_GAME}개까지 쓸 수 있어요. 쓴 것을 고쳐 보세요.`);
    }
    const id = await createGameFeedback({ gameId, studentId: me.studentId, text: cleaned.text });
    return ok({ id });
  });
}

export async function PATCH(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired", "수업 코드로 들어온 뒤에 고칠 수 있어요.");
    const body = await readJson<{ id?: string; text?: string }>(request);
    const row = await getGameFeedback(String(body?.id ?? ""));
    if (!row) return fail("not_found");
    if (!canEdit(row, { studentId: me.studentId })) return fail("unauthorized", "내가 쓴 댓글만 고칠 수 있어요.");
    const cleaned = cleanFeedback(body?.text);
    if ("error" in cleaned) return fail("invalid_input", cleaned.error);
    await updateGameFeedback(row.id, cleaned.text);
    return ok();
  });
}

export async function DELETE(request: Request) {
  return guard(async () => {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const row = await getGameFeedback(id);
    if (!row) return fail("not_found");
    const [me, teacher] = await Promise.all([readStudentSession(), readTeacherSession()]);
    if (!teacher && !canEdit(row, { studentId: me?.studentId })) {
      return fail("unauthorized", "내가 쓴 댓글만 지울 수 있어요.");
    }
    await deleteGameFeedback(row.id);
    return ok();
  });
}

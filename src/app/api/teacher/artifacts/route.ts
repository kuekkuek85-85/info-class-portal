import { fail, guard, ok, readJson } from "@/lib/api";
import {
  getArtifactById,
  getSession,
  listSessionArtifacts,
  listFeedbacksFor,
  studentNameMap,
  updateArtifact,
  upsertFeedback,
} from "@/lib/db";
import { activityIdFor, displayName, toCard } from "@/lib/gallery";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";
import { DEFAULT_FEEDBACK_PROMPTS, TEACHER_AUTHOR_ID } from "@/lib/types";

/**
 * 교사용 작품 목록·열람·숨김·피드백.
 *
 * 숨김은 1클릭이어야 한다. 부적절한 게시물이 교실 앞 화면에 떠 있는 30초는 아주 길다.
 * 삭제가 아니라 숨김인 이유는, 학생이 그린 것을 교사가 지워 버리는 일을 만들지 않기
 * 위해서다 — 안 보이게만 하고 나중에 같이 이야기한다.
 *
 * 자동 폴링 대상이 아니다. 대시보드가 이 API 를 5초마다 부르면 작품 28편의 획을
 * 통째로 다시 읽는다 (PRD 10장 D2).
 */

export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const params = new URL(request.url).searchParams;
    const sessionId = params.get("sessionId");
    const artifactId = params.get("id");

    if (!sessionId) return fail("invalid_input");

    const session = await getSession(sessionId);
    if (!session) return fail("not_found");

    const activityId = activityIdFor(session);
    if (!activityId) return ok({ activity: false, rows: [], stats: null });

    // 작품 한 편만 펼쳐 보기
    if (artifactId) {
      const artifact = await getArtifactById(artifactId);
      if (!artifact || artifact.activityId !== activityId) return fail("not_found");

      const [names, feedbacks] = await Promise.all([
        studentNameMap([artifact.studentId]),
        listFeedbacksFor([artifact.id]),
      ]);
      const authorNames = await studentNameMap(
        feedbacks.map((row) => row.authorId).filter((id) => id !== TEACHER_AUTHOR_ID),
      );

      /*
       * 산출물을 **이 세션(회기)의 것으로만** 좁힌다.
       *
       * 마음 톡톡은 회기가 활동 통(activityId)을 이어 쓴다(예: 2·3회기 모두 mt-2026-2).
       * 그래서 산출물 문서 하나에 여러 회기의 답·그림이 누적된다. 그대로 보이면 2회기를
       * 열었는데 3회기의 힐링 스페이스 답·그림까지 뜬다. 그 세션 활동지 문항 키로 답을
       * 거르고, 그리기 장소가 없는 회기(그림 안 그린 회기)는 그림(strokes)을 감춘다.
       */
      const worksheet = session.activity?.worksheet ?? [];
      // 활동지 문항 키 + 앱 링크(build_url)만 남긴다. build_url 은 문항 키가 아니라 별도 저장이라
      // 함께 넣어야 '만든 앱' 링크가 유지된다.
      const allowKeys = [...worksheet.map((q) => q.key), "build_url"];
      const hasDrawing = (session.activity?.places?.length ?? 0) > 0;
      const fullCard = toCard(artifact, displayName(names.get(artifact.studentId)), allowKeys);
      const card = hasDrawing ? fullCard : { ...fullCard, strokes: [], texts: [] };

      return ok({
        card,
        studentId: artifact.studentId,
        status: artifact.status,
        hidden: artifact.hidden,
        worksheet,
        /*
         * 수행평가 차시인가 (제출 칸이 있는가).
         *
         * 그렇다면 아래 두 칸짜리 서식을 쓰면 안 된다. 그 서식은 **친구 작품 보기용**
         * 이라, 갤러리를 끈 차시에서는 교사가 써 넣어도 학생 화면에 나올 곳이 없다.
         * 대신 제출 칸이 읽는 통로(artifact.teacherFeedback)로 보낸다.
         */
        hasSubmit: worksheet.some(
          // 제출 칸이든 선생님 말 칸이든, 학생 화면에 artifact.teacherFeedback 을
          // 그리는 자리가 있으면 한 칸짜리 서식으로 받는다
          (q) => q.kind === "submit" || q.kind === "teacher_note",
        ),
        /** 제출 칸이 보여줄 교사 피드백. 고쳐 쓸 때 원래 글을 띄운다 */
        teacherNote: artifact.teacherFeedback?.note ?? "",
        // 교사도 학생과 같은 두 칸에 남긴다 — 질문이 다르면 학생 눈에 다른 종류의 말이 된다
        feedbackPrompts: session.activity?.feedbackPrompts ?? DEFAULT_FEEDBACK_PROMPTS,
        feedbacks: feedbacks.map((row) => ({
          id: row.id,
          mine: row.authorId === TEACHER_AUTHOR_ID,
          from:
            row.authorId === TEACHER_AUTHOR_ID
              ? "선생님"
              : displayName(authorNames.get(row.authorId)),
          foundTech: row.foundTech,
          question: row.question,
          authorReply: row.authorReply ?? "",
          // 이모지 반응도 내용이다 — 글 없이 반응만 남긴 피드백이면 이것만 뜬다.
          // 옛 단일 reaction 값은 reactions 로 옮겨 읽는다 (types 의 @deprecated).
          reactions: row.reactions ?? (row.reaction ? [row.reaction] : []),
        })),
      });
    }

    // 목록 — 획은 빼고 제목만. 28편치 좌표를 목록에 실을 이유가 없다.
    const rows = await listSessionArtifacts(session, activityId);
    const names = await studentNameMap(rows.map((row) => row.studentId));
    // 그림 안 그린 회기(그리기 장소 없음)는, 통을 이어 쓴 다른 회기의 그림 수를 세지 않는다.
    const listHasDrawing = (session.activity?.places?.length ?? 0) > 0;
    /*
     * HTML 게임 칸(html_play, 36차)이 있는 차시만 줄마다 「실행」 단추를 단다.
     * 코드 자체는 목록에 싣지 않는다(28편이면 수백 KB) - 누르면 그 한 편만 따로 받는다.
     */
    const listWorksheet = session.activity?.worksheet ?? [];
    const htmlKeys = listWorksheet.filter((q) => q.kind === "html_play").map((q) => q.key);
    const titleKey = listWorksheet.find((q) => /(^|_)title$/.test(q.key) && q.kind !== "html_play")?.key;
    const playOf = (answers: Record<string, string> | undefined) => {
      if (htmlKeys.length === 0) return null;
      const key = htmlKeys.find((k) => (answers?.[k] ?? "").trim());
      if (!key) return null;
      return { key, gameTitle: titleKey ? (answers?.[titleKey] ?? "").trim().slice(0, 60) : "" };
    };

    return ok({
      activity: true,
      rows: rows.map((row) => ({
        id: row.id,
        author: displayName(names.get(row.studentId)),
        place: row.place,
        year: row.year,
        status: row.status,
        hidden: row.hidden,
        strokeCount: listHasDrawing ? (row.strokes?.length ?? 0) : 0,
        updatedAt: row.updatedAt,
        studentId: row.studentId,
        play: playOf(row.answers),
      })),
      stats: {
        total: rows.length,
        submitted: rows.filter((row) => row.status === "submitted").length,
        hidden: rows.filter((row) => row.hidden).length,
      },
    });
  });
}

export async function PATCH(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const body = await readJson<{
      id?: string;
      hidden?: boolean;
      foundTech?: string;
      question?: string;
    }>(request);
    if (!body?.id) return fail("invalid_input");

    const artifact = await getArtifactById(body.id);
    if (!artifact) return fail("not_found");

    if (typeof body.hidden === "boolean") {
      await updateArtifact(artifact.id, { hidden: body.hidden });
    }

    // 교사 피드백도 학생과 같은 두 칸 양식을 쓴다. 교사만 자유 서술을 쓰면
    // 학생이 받는 말의 성격이 달라지고, 그게 곧 "평가"로 읽힌다.
    if (typeof body.foundTech === "string" || typeof body.question === "string") {
      await upsertFeedback({
        artifactId: artifact.id,
        authorId: TEACHER_AUTHOR_ID,
        ownerId: artifact.studentId,
        classNo: artifact.classNo,
        foundTech: String(body.foundTech ?? "").trim().slice(0, 200),
        question: String(body.question ?? "").trim().slice(0, 200),
      });
    }

    return ok();
  });
}

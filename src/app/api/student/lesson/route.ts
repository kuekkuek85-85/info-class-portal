import { fail, guard, ok } from "@/lib/api";
import { toEmbedUrl } from "@/lib/embed";
import {
  getMoodEntry,
  getQuizAnswer,
  getReflection,
  getSession,
  isSessionClosed,
  listReflections,
  studentNameMap,
} from "@/lib/db";
import { publicQuestions, quizView } from "@/lib/quiz";
import { readStudentSession } from "@/lib/session";
import { answersOf, hasAnswer, quizAnswersOf, type PhaseContent } from "@/lib/types";

/**
 * 오늘 그 교시 수업 화면에 필요한 것 전부를 한 번에 내려준다.
 *
 * 30분 수업에서 요청을 나누면 그만큼 로딩이 늘어난다. 28명 동시 접속을 감안해 왕복을 줄인다.
 * 단계 전환만 따로 /api/student/phase 로 가볍게 확인한다.
 *
 * 내용은 세션에 복사된 스냅샷을 쓴다 — 교사가 다음 반을 위해 차시 계획을 고쳐도 이미 진행 중인
 * 수업의 내용은 바뀌지 않는다 (PRD 5.1).
 */

function present(content: PhaseContent | undefined) {
  /*
   * 새 창으로 여는 링크는 주소를 그대로 보낸다.
   *
   * toEmbedUrl 은 유튜브 주소를 iframe 용으로 바꾸는 함수다. 새 창으로 열 주소까지
   * 바꾸면 학생이 임베드 전용 페이지로 끌려간다.
   */
  const newTab = content?.openInNewTab === true;

  return {
    heading: content?.heading ?? "",
    body: content?.body ?? "",
    url: content?.url ? (newTab ? content.url : toEmbedUrl(content.url)) : "",
    cards: content?.cards ?? [],
    tabs: content?.tabs ?? [],
    openInNewTab: newTab,
    linkLabel: content?.linkLabel ?? "",
    topLinks: content?.topLinks ?? [],
  };
}

export async function GET() {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");

    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");

    const questions = session.reflectionQuestions ?? [];

    const [mood, reflection, quizAnswer] = await Promise.all([
      getMoodEntry(session.id, me.studentId),
      getReflection(session.id, me.studentId),
      getQuizAnswer(session.id, me.studentId),
    ]);

    // 다른 학생 글 공개는 차시별 교사 설정. 기본값은 비공개 (PRD 3.4)
    let peers: { name: string; answers: string[] }[] = [];
    if (session.reflectionPublic) {
      const rows = (await listReflections(session.id)).filter(
        // 제출한 글만 보여준다. draft 는 아직 쓰는 중인 자동 임시저장본이라,
        // 고치다 만 문장이 실명과 함께 반 전체에 뜨면 안 된다.
        (row) => !row.draft && hasAnswer(row) && row.studentId !== me.studentId,
      );
      const names = await studentNameMap(rows.map((row) => row.studentId));
      peers = rows.map((row) => ({
        name: names.get(row.studentId)?.name || "친구",
        answers: answersOf(row),
      }));
    }

    return ok({
      me: { studentId: me.studentId, name: me.name, classNo: me.classNo },
      session: {
        id: session.id,
        phase: session.phase,
        closed: isSessionClosed(session),
        lessonNo: session.lessonNo,
        title: session.title,
        /*
          분반으로 여는 수업이면 그 이름 ("화요일 1기").
          학생 화면 머리글이 "1학년 1반" 이라고 찍고 있었는데, 이 수업에는 1반이라는 것이
          없다 — 22명이 5~8반에서 모여 앉는다. 반 번호는 데이터 통 번호일 뿐이다.
        */
        groupLabel: session.groupLabel ?? "",
        // 이 수업 전에 이미 통과했는가 (types.ts prePassed). 명단은 내보내지 않고 나만 본다
        prePassed: (session.prePassed ?? []).includes(me.studentId),
        // 보충 세션의 part 고르기 (types.ts partSessions). 명단은 내보내지 않고 나에게 해당하는지만 싣는다
        parts: (session.partSessions ?? []).map((p) => ({
          sessionId: p.sessionId,
          label: p.label,
          current: p.sessionId === session.id,
          forMe: p.roster.includes(me.studentId),
        })),
        moodCheckEnabled: session.moodCheckEnabled,
        game: present(session.game),
        gameExplainer: present(session.gameExplainer),
        // 보상 게임(성찰 단계) — 구조가 PhaseContent 와 달라 그대로 실어 보낸다
        rewardGame: session.rewardGame,
        progress: present(session.progress),
        assessment: present(session.assessment),
        // 영상 주소는 학생에게 내려보내지 않는다. 전자칠판으로 같이 보는 구조라
        // 태블릿에 주소가 있으면 각자 다른 지점을 보거나 유튜브로 빠져나간다 (PRD 3.2).
        video: { heading: session.video?.heading ?? "", body: session.video?.body ?? "", url: "" },
        // 영상 볼 때 띄울 "생각할 것". 비어 있으면 화면이 성찰 질문으로 물러난다
        videoPrompts: session.videoPrompts ?? [],
        reflectionQuestions: questions,
        // 성찰 화면에 함께 띄울 그림 (9차시 실천 수칙). 없으면 안 온다
        reflectionImage: session.reflectionImage,
        reflectionPublic: session.reflectionPublic,
        freeNavigation: session.freeNavigation ?? false,
        // 혼자 하는 보충 세션의 첫 단계(12/4). 여기 실어야 학생 화면까지 온다
        freeStartPhase: session.freeStartPhase,
        // "다 했어요" 제출 버튼 숨김 여부(24차~). 기본 false=기존대로 보임.
        hideDoneButton: session.hideDoneButton ?? false,
        // 접속 직후 앱 링크 제출 모달을 띄울 학번 목록. 여기 실어야 클라로 전달된다(안 실으면
        // undefined 로 조용히 무력화 — 기존 함정). 없으면 빈 배열이라 아무에게도 안 뜬다.
        linkPromptStudentIds: session.linkPromptStudentIds ?? [],
        // 모든 학생 「내 앱 최종 확인」 팝업 (12/15). 여기 실어야 클라로 온다
        appLinkConfirm: session.appLinkConfirm ?? false,
        // 단계 순서(차시가 정함). 되돌아가기 줄이 이걸 존중해 phaseOrder 에 없는 단계(예: 기분)는
        // 안 띄운다 — 교사 대시보드 단추(availablePhase)와 같은 기준.
        phaseOrder: session.phaseOrder ?? [],
        phaseLabels: session.phaseLabels ?? {},
        // 라이브 발표 진행을 띄우는 단계(정적 설정). 이 단계에서는 활동지 대신 발표 화면을 그린다.
        presentationPhase: session.presentationPhase,
        // 문항과 선지만. 정답·해설은 교사가 공개한 뒤 /api/student/phase 로 따로 내려간다.
        quizQuestions: publicQuestions(session),
        // 활동지·장소 선택지. 그림 자체는 /api/student/artifact 로 따로 받는다.
        activity: session.activity
          ? {
              activityId: session.activity.activityId,
              places: session.activity.places ?? [],
              year: session.activity.year ?? 2040,
              /*
                분반별 주소 표는 학생에게 내려보내지 않는다.

                수업을 만들 때 이미 그 분반 것만 남기고 지우지만(db.ts 의 snapshotOf),
                그 전에 만들어진 수업 문서에는 표가 그대로 남아 있다. 활동지는 여기서
                통째로 내려가므로, 한 줄이 빠지면 화요일 1기 학생의 브라우저에
                목요일 2기 캔바 초대 토큰이 실려 간다.
              */
              worksheet: (session.activity.worksheet ?? []).map((q) => {
                /*
                  cloze 정답(blanks.answer)은 **학생 화면으로 안 보낸다** — 드롭다운 보기만 가고,
                  정답·채점은 서버(cloze-grade)가 세션 문서에서 직접 읽는다. 안 떼면 devtools 로 답이
                  보인다. (linkUrlByGroup 도 분반 토큰이라 같은 자리에서 뗀다.)
                */
                const hasClozeAnswer =
                  q.kind === "cloze" && (q.clozeLines ?? []).some((l) => (l.blanks ?? []).length > 0);
                // checkGoal(코드 채점 기준)도 서버 전용 — 학생 화면엔 안 보낸다(ai-feedback 라우트가 세션에서 읽음)
                const hasCheckGoal = !!q.checkGoal;
                // class_poll 문제(정답·협력 번호 포함)도 서버 전용 - 학생은 /api/student/class-poll 로 지금 문제만 받는다
                const hasPollItems = !!q.pollItems;
                if (!q.linkUrlByGroup && !hasClozeAnswer && !hasCheckGoal && !hasPollItems) return q;
                const rest = { ...q };
                delete rest.pollItems;
                delete rest.linkUrlByGroup;
                delete rest.checkGoal;
                if (hasClozeAnswer) {
                  rest.clozeLines = (q.clozeLines ?? []).map((l) => ({
                    ...l,
                    blanks: (l.blanks ?? []).map((b) => ({ options: b.options })),
                  }));
                }
                return rest;
              }),
              /*
                여기 빠뜨리면 그림판에 "기술 예시" 단추가 조용히 안 생긴다.
                이 자리에서 필드를 하나씩 골라 내보내고 있어서, 활동에 값을 넣어도
                학생 화면까지 오지 않는다 — 4차시 openInNewTab 이 그렇게 사라졌었다.
              */
              techExamples: session.activity.techExamples ?? [],
              // 그리기 첫 화면 문구. 안 보내면 학생이 "어디를 그릴까요?" 만 보고
              // 3차시처럼 아무 미래 도시를 그린다 (types.ts 의 drawPrompt)
              drawPrompt: session.activity.drawPrompt ?? null,
              /*
                그림 제목의 틀. 안 실으면 화면이 기본 문구("○○년의 △△")로 물러난다 —
                계획에 적어 두어도 학생 화면은 옛 제목 그대로다 (artifact-title.ts).
                바로 아래 sourceHints·galleryEnabled 와 같은 함정이다.
              */
              artifactTitle: session.activity.artifactTitle ?? "",
              // 그림판 밑그림(머리 윤곽선 등)·두 번째 그림판·포트폴리오. 안 실으면 화면에 안 닿는다
              // (위 artifactTitle 과 같은 함정 — 이 자리에서 필드를 하나씩 골라 내보낸다)
              drawBackground: session.activity.drawBackground ?? null,
              drawSkipPlace: session.activity.drawSkipPlace === true,
              // 그리기 단계를 AI 이미지 생성으로 바꾸는 플래그(8회기 뇌구조). 안 실으면 화면이
              // undefined 로 읽어 DrawBoard 로 물러난다 (위 함정들과 같다).
              brainImage: session.activity.brainImage ?? false,
              secondDraw: session.activity.secondDraw ?? null,
              portfolio: session.activity.portfolio ?? false,
              // 돌아보기 제목·안내를 '8주·회기' 대신 '수업' 으로 부르는 차시인가 (목록 자체는 portfolio 라우트가 쓴다)
              portfolioNamed: (session.activity.portfolioSections?.length ?? 0) > 0,
              // 돌아보기 묶음 단계 (정보 43차): 단계 → 묶음 이름. 그 단계에서 그 묶음만 보인다
              portfolioSteps: session.activity.portfolioSteps ?? null,
              // 마음일기(마음 체크인 리포트) 단계 플래그. 위 함정과 같다 — 여기 실어야
              // 학생 화면(mooddiary)에서 MoodReportView 가 뜬다.
              moodReport: session.activity.moodReport ?? false,
              // 「나의 정보 일기」 (정보 12/28). 여기 실어야 mooddiary 단계에서 일기가 뜬다
              infoDiary: session.activity.infoDiary ?? false,
              // 성찰 단계 위 「선생님이 보내는 편지」 (정보 12/28)
              teacherLetter: session.activity.teacherLetter ?? "",
              // 활동지를 그리기 앞에 두는가. 위와 같은 이유로 여기 실어야 화면에 닿는다
              worksheetFirst: session.activity.worksheetFirst ?? false,
              // 활동지 첫 화면 문구. 안 보내면 "무엇을 그렸는지 적어 주세요" 가 그대로
              // 뜨고, 그림 설명이 아닌 활동지(6차시 기사 쓰기)에서 거짓말이 된다
              worksheetIntro: session.activity.worksheetIntro ?? null,
              sourceHints: session.activity.sourceHints ?? null,
              /*
                출처 두 칸을 아예 안 띄우는 차시가 있다.

                바로 위 galleryEnabled 와 같은 함정이다 — 이 줄을 빠뜨리면 화면 쪽에서
                undefined 가 되어 "안 적혔으니 띄운다" 로 읽힌다. 계획에 false 를
                적어 두어도 학생 화면에는 그대로 뜬다.
              */
              sourcesEnabled: session.activity.sourcesEnabled ?? true,
              /*
                감정을 쓰는 차시는 서로 구경하기를 막는다. 이 줄을 빠뜨리면 화면 쪽에서
                값이 undefined 가 되어 "안 적혔으니 연다" 로 읽히고, 마음 이야기가
                반 전체에 걸린다 — 빠뜨렸을 때 조용히 열리는 쪽이라 특히 위험하다.
              */
              galleryEnabled: session.activity.galleryEnabled ?? true,
              /*
                '감상 전용' 단계 플래그(galleryOnly). 이 줄을 빠뜨리면 화면 쪽에서 undefined 가
                되어 pureGallery 가 늘 false — gallery 단계에서 그림/활동지 탭이 그대로 뜬다
                (위 galleryEnabled·sourcesEnabled 와 똑같은 '한 줄씩 골라 내보내는' 함정이었다).
              */
              galleryOnly: session.activity.galleryOnly ?? false,
              /*
                힐링 스페이스(wrapheal) 그림 익명 감상 플래그. galleryOnly 와 똑같이, 이 줄을
                빠뜨리면 클라이언트에서 undefined 가 되어 감상 탭이 안 열린다(① 에서 당한 누락 방지).
              */
              healingGallery: session.activity.healingGallery ?? false,
              // 감상 노출 범위. 감상 단계의 활동지 탭도 이 키가 가리키는 활동으로 좁힌다
              // (한 단계에만 걸렸을 때). 안 실으면 화면 쪽에서 좁히지 못한다.
              galleryAnswerKeys: session.activity.galleryAnswerKeys ?? [],
              // 배정만 노출하는 동료 검토 차시. 되돌아가기 목록에 감상을 단독 단계로 띄울지 정한다(lesson/page 의 galleryStandalone)
              galleryAssignedOnly: session.activity.galleryAssignedOnly === true,
              galleryNoun: session.activity.galleryNoun ?? "",
              // 왼쪽 활동지 탭 이름. 안 실으면 화면이 기본값 "활동지 쓰기" 로 물러난다
              worksheetTabLabel: session.activity.worksheetTabLabel ?? "",
              // 33차 단계별 교사 검토·복붙 차단 플래그. 위 함정과 같다 - 여기 실어야 학생 화면에 닿는다
              stepReview: session.activity.stepReview ?? null,
              noClipboard: session.activity.noClipboard === true,
              noClipboardPhases: session.activity.noClipboardPhases ?? [],
              // 37차 대표 게임 투표 규칙 (투표 칸이 자기 API 로도 다시 받지만, 화면이 기준 문구를 먼저 그린다)
              gameVote: session.activity.gameVote ?? null,
              // 37차 피드백 칸 위 한 줄 안내 ("내 이름이 함께 보여요")
              feedbackNotice: session.activity.feedbackNotice ?? "",
            }
          : null,
        date: session.date,
        period: session.period,
        classNo: session.classNo,
      },
      quiz: quizView(session),
      myQuizAnswers: quizAnswersOf(quizAnswer),
      mood: mood ? { mood: mood.mood, reason: mood.reason } : null,
      reflection: reflection
        ? { answers: answersOf(reflection), draft: reflection.draft }
        : null,
      peers,
    });
  });
}

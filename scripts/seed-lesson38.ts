/**
 * 38차시 계획 등록 - 「대표 후보 게임 시험하고 고치기」 (2026-12-10 교사 결정).
 *
 *   node --env-file=.env.local scripts/seed-lesson38.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson38.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * 목적: 39차 반대항 대회 전에, 37차에서 뽑힌 우리 반 대표 후보 게임을 반 친구들이 직접 해 보며
 * 오류와 개선점을 남기고, 만든 학생은 그 피드백으로 게임을 고친다. 점수 저장·순위판·코드 고정·
 * 다른 반 게임 열기는 39차로 미룬다.
 * 활동 통은 36·37차와 같은 game-upgrade - gu36_* 답·바이브 코딩 기록·게임 코드를 그대로 이어 쓴다.
 *
 * ## 흐름 (45분, 되돌아가기 off)
 *   대기(마음 체크인 + 파이썬 타자 도우미 링크)
 *   → ① 후보 게임 시험하기 (gallery): 우리 반 대표 후보만(galleryVoteCandidates). 피드백이 적은 게임부터,
 *      아직 내가 시험 안 한 것 중 가장 적게 받은 2편이 꼭 보기. 쓴 사람 이름은 보인다(feedbackShowAuthor).
 *   → ② 역할별 (build, 문항 audience):
 *      · 대표 후보: 승인된 피드백(my_feedback)을 보며 바이브 코딩으로 고치고 점수 보내기를 넣는다(39차 참가 조건).
 *      · 나머지(37차 미제출 포함): 내 게임은 안 고치고 후보 게임을 계속 하며 피드백·연습 기록 도전.
 *      후보가 오늘 고친 게임은 「고쳐짐」으로 목록 위로 올라간다.
 *   → ③ 마무리 성찰
 *
 * 악플 막기(교사 요청): 틀 있는 세 칸(좋았던 점 필수 → 오류 → 개선), 이름 공개, 금칙어 거르기(bad-words.ts),
 * 교사 숨기기, 교사 승인 후 공개(세션 feedbackApproval, 38차는 켠 채로 연다).
 * 연습 기록: 게임이 보낸 점수의 최고값을 화면에 보이고 피드백 문서 practiceBest 에 붙인다(39차 대회 기록과 따로).
 *
 * 1-1 두 시간은 같은 계획으로 세션을 교시마다 열고 단계만 바꾼다(lesson38-variants.ts).
 */

import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

import { GAME_SCORE_PROMPT } from "../src/lib/play-window.ts";
import type { LessonPhase, LessonPlan, PhaseContent, WorksheetQuestion } from "../src/lib/types.ts";
import { DEFAULT_38, variantFor } from "./lesson38-variants.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다. --env-file=.env.local 을 붙였는지 확인하세요.`);
    process.exit(1);
  }
  return value;
}

const app = initializeApp({
  credential: cert({
    projectId: requiredEnv("FIREBASE_PROJECT_ID"),
    clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
    privateKey: requiredEnv("FIREBASE_PRIVATE_KEY")
      .replace(/^["']|["']$/g, "")
      .replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore(app);
db.settings({ ignoreUndefinedProperties: true });

const LESSON_PLANS = "lessonPlans";
const LESSON_NO = 38;
const FORCE = process.argv.includes("--force");
const ACTIVITY_ID = "game-upgrade";

const Q = (q: Partial<WorksheetQuestion> & Pick<WorksheetQuestion, "key" | "phase" | "label" | "kind">): WorksheetQuestion =>
  ({ hint: "", maxLength: 0, ...q }) as WorksheetQuestion;

const CANDIDATE = "candidate" as const;
const OTHERS = "others" as const;

const WORKSHEET: WorksheetQuestion[] = [
  /* ② 역할별 (build) - 후보가 아닌 학생: 후보 게임 계속 하기·기록 도전 */
  Q({
    key: "_gu38_others_note",
    phase: "build",
    audience: OTHERS,
    label: "🎮 나는 게임 테스터! - ② 다른반 대표 게임하기",
    hint:
      "다른 반 대표 게임을 해 보고, 완성도를 높일 피드백과 최고 기록을 남겨요.\n" +
      "「고쳐짐」이 붙은 게임은 만든 친구가 방금 고친 게임이에요. 먼저 해 봐요.\n" +
      "내 게임은 고치지 않아도 돼요. 피드백을 남기면 최고 기록도 함께 남아요(연습 기록).",
    kind: "note",
  }),
  Q({
    key: "_gu38_others_play",
    phase: "build",
    audience: OTHERS,
    label: "",
    kind: "candidate_gallery",
    galleryScope: "others",
  }),

  /* ② 역할별 (build) - 대표 후보: 내 게임 고치기 */
  Q({
    key: "_gu38_fix_note",
    phase: "build",
    audience: CANDIDATE,
    label: "🏅 내 게임이 우리 반 대표 게임이에요 - ② 내 게임 고치기",
    hint:
      "먼저 내 게임을 끝까지 해 보고 「점수 전송 확인: ○○점」이 뜨는지 확인해요. 39차 대회 참가 조건이에요.\n" +
      "안 뜨면 AI에게 '게임이 끝나면 점수를 보내 줘'라고 부탁해요. 피드백은 선생님 확인 뒤에 와요.\n" +
      "피드백(다른 반 친구 것도 와요)이 오면 하나씩 고쳐 달라고 하고, 「AI가 만든 마지막 코드 가져오기」로 내 게임 칸을 꼭 바꿔요.",
    kind: "note",
  }),
  Q({ key: "_gu38_feedback", phase: "build", audience: CANDIDATE, label: "내 게임에 온 피드백", kind: "my_feedback" }),
  Q({
    key: "gu36_title",
    phase: "build",
    audience: CANDIDATE,
    label: "게임 이름 (친구들에게 이 이름으로 보여요)",
    hint: "비워 두면 「게임 3」처럼 번호로 보여요. 내 이름이나 학번은 넣지 않아요.",
    kind: "text",
    maxLength: 40,
  }),
  Q({
    key: "gu36_howto",
    phase: "build",
    audience: CANDIDATE,
    label: "게임 소개 한 줄 - 어떻게 하나요? (친구에게 보여요)",
    hint: "예) 방향키로 피하고 스페이스로 점프! 오래 버틸수록 점수가 올라요",
    kind: "text",
    maxLength: 150,
  }),
  // 피드백 9 보충(12/11 교사 "이름, 소개, 코드 등 다 수정"): 36차 기획 칸도 같은 저장 칸으로 고칠 수 있게
  Q({
    key: "gu36_idea",
    phase: "build",
    audience: CANDIDATE,
    label: "업그레이드 아이디어 (고칠 때만)",
    hint: "36차에 쓴 기획이에요. 바꾸면 바이브 코딩 프롬프트에 같이 들어가요.",
    kind: "long",
    maxLength: 500,
  }),
  Q({ key: "gu36_screen", phase: "build", audience: CANDIDATE, label: "화면 기획 (고칠 때만)", kind: "long", maxLength: 800 }),
  Q({ key: "gu36_func", phase: "build", audience: CANDIDATE, label: "기능 기획 - 조작 방법도 (고칠 때만)", kind: "long", maxLength: 800 }),
  Q({
    key: "gu36_vibe",
    phase: "build",
    audience: CANDIDATE,
    label: "바이브 코딩",
    kind: "vibe_code",
    vibeTarget: "html",
    vibeBaseCode: "",
    vibeContinue: true,
    vibePromptLabel: "프롬프트 - 받은 피드백 중 무엇을 고쳐 달라고 할까요?",
    vibeSendLabel: "바이브 코딩 하기",
    vibePlaceholder: "예) 마지막으로 받은 코드에서 이어서, 벽에 부딪히면 게임이 멈추고 「다시 하기」가 안 눌려. 고쳐 줘.",
    vibePromptIntro:
      "웹 게임을 HTML 파일 하나로 완성해 줘. 지난번에 만든 코드가 있으면 그 코드에서 이어서 고치고, 없으면 아래 기획대로 새로 만들어 줘. " +
      "시작부터 끝까지 막힘 없이 돌아가게 하고, 끝나면 「다시 하기」가 되게 해 줘. 꼭 지킬 것: " +
      GAME_SCORE_PROMPT,
    vibePromptFrom: [
      { key: "gu36_game", label: "원작 게임" },
      { key: "gu36_topic", label: "직접 정한 주제와 규칙" },
      { key: "gu36_title", label: "게임 이름(화면 제목)" },
      { key: "gu36_idea", label: "업그레이드 아이디어" },
      { key: "gu36_screen", label: "화면" },
      { key: "gu36_func", label: "기능·조작 방법" },
    ],
  }),
  Q({
    key: "gu36_html",
    phase: "build",
    audience: CANDIDATE,
    label: "내 게임 (고친 뒤 다시 가져와 저장해요)",
    hint: "「AI가 만든 마지막 코드 가져오기」 → 「새 탭에서 게임하기」로 끝까지 해 봐요. 끝나면 이 탭으로 돌아와요.",
    kind: "html_play",
    htmlFromVibeKey: "gu36_vibe",
    maxLength: 120000,
  }),
  // 후보 학생도 다 고치면 바로 다른 반 게임 도전 (12/11 교사: 잠금 없이 늘 열어 두고 고치기를 먼저)
  Q({
    key: "_gu38_cand_more_note",
    phase: "build",
    audience: CANDIDATE,
    label: "다 고쳤으면 아래에서 다른반 대표 게임하기!",
    hint:
      "내 게임을 고치고 점수 전송까지 확인했다면 다른 반 대표 게임을 해 봐요.\n" +
      "완성도를 높일 피드백과 최고 기록을 남겨요. 새 피드백이 오면 다시 위로 올라가 고쳐요.",
    kind: "note",
  }),
  Q({
    key: "_gu38_cand_more_play",
    phase: "build",
    audience: CANDIDATE,
    label: "",
    kind: "candidate_gallery",
    galleryScope: "others",
  }),

  /* 고친 게임 다시 해 보기 (grill) - 1-1 5교시만 쓰는 단계(lesson38-variants.ts). 모두 */
  Q({
    key: "_gu38_retry_note",
    phase: "grill",
    label: "고친 게임 다시 해 보기",
    hint:
      "「고쳐짐」이 붙은 게임이 맨 위에 있어요. 다시 해 보고 나아졌는지 알려 줘요.\n" +
      "대표 게임을 만든 친구도 다른 대표 게임을 해 봐요. 최고 기록에도 도전해요.",
    kind: "note",
  }),
  Q({ key: "_gu38_retry_play", phase: "grill", label: "", kind: "candidate_gallery" }),
];

function empty(): PhaseContent {
  return { heading: "", body: "", url: "" };
}

const PLAN: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO,
  title: "대표 게임 시험하고 고치기",
  moodCheckEnabled: true,
  hideDoneButton: true,

  game: {
    heading: "기다리는 동안 - 파이썬 타자 연습",
    body:
      "수업이 시작되길 기다리는 동안 파이썬 타자 연습을 해 봐요.\n" +
      "아래 단추로 새 탭에서 열려요. 수업이 시작되면 돌아오세요.",
    url: "link:https://python-typing-helper.vercel.app/",
  },
  gameExplainer: empty(),

  progress: empty(),
  assessment: empty(),
  video: empty(),

  // 피드백 11(12/11 교사): 마무리 성찰은 한 문항만
  reflectionQuestions: ["오늘 해본 대표 게임들 중에서 기억에 남는 게임과 그 이유를 적어요"],
  strictPhaseOrder: true,
  reflectionPublic: false,
  reflectionAnswerKey: "gu38_reflect",

  // 게임은 새 창으로 연다 - 대기·시험·역할별·다시 해 보기 모두 창을 오간다
  focusExempt: ["waiting", "gallery", "build", "grill"],
  // 기본(한 시간 반). 1-1 두 시간은 세션마다 lesson38-variants.ts 로 바꾼다
  phaseLabels: DEFAULT_38.phaseLabels,
  phaseOrder: DEFAULT_38.phaseOrder,
  freeNavigation: false,

  activity: {
    activityId: ACTIVITY_ID,
    places: [],
    year: 2036,
    worksheet: WORKSHEET,
    sourcesEnabled: false,

    // ① 후보 게임 시험하기 - 우리 반 대표 후보만, 적게 받은 게임부터. 만든 사람 이름은 숨기고 게임 이름만
    galleryEnabled: true,
    galleryOnly: true,
    galleryVoteCandidates: true,
    galleryAssignedOnly: true,
    galleryShowMore: true,
    // 피드백 7(12/11 교사): 꼭 보기 끄고 대표 게임 전체를 한 목록으로 (고쳐짐 → 반 순서·득표 순위)
    galleryNoAssign: true,
    peerCount: 2,
    galleryNoun: "게임",
    galleryTabLabel: "우리반 대표 게임하기",
    galleryShowStudentId: false,
    galleryNumberKey: "gu36_title",
    galleryAnswerKeys: ["gu36_title", "gu36_howto", "gu36_html"],
    galleryAnswerLabels: {
      gu36_title: "게임",
      gu36_howto: "소개",
      gu36_html: "해 보기",
    },
    // 규칙 안내 한 줄 (피드백 8, 12/11 교사)
    galleryIntro: "만든 친구가 읽어요. 고칠 수 있게 구체적으로 써요.",
    // 악플 막기: 금칙어(노골적인 욕만) + 교사 승인 (세션 feedbackApproval)
    // 피드백 8(12/11 교사 "텍스트 필드 한 개만"): 칸 나누기·좋았던 점 필수 없이 글상자 하나
    // 피드백 15(12/11 교사 "내용만, 작성자는 익명"): 학생에게는 이름 없이. 교사 피드·패널은 그대로 이름이 보인다
    feedbackShowAuthor: false,
    feedbackNotice: "피드백은 이름 없이 전달돼요.",
    feedbackPrompts: {
      found: {
        label: "피드백",
        placeholder: "오류나 더 좋아질 점을 적어 주세요",
      },
      question: { label: "", placeholder: "" },
    },

    // 후보·게임 번호를 읽는 설정 (37차 투표와 같은 값. 38차에는 투표 칸이 없어 투표는 열리지 않는다)
    gameVote: {
      criterion: "재미있고, 다른 반과 겨루기 좋은 게임에 투표해요 (점수가 나오는 게임으로)",
      votesPerStudent: 3,
      topN: 5,
      allowSelf: false,
      htmlKey: "gu36_html",
      titleKey: "gu36_title",
    },
  },
};

async function main(): Promise<void> {
  const found = await db.collection(LESSON_PLANS).where("lessonNo", "==", LESSON_NO).get();
  const mine = found.docs.filter((d) => !(d.data() as { variant?: string }).variant);
  const now = Date.now();
  if (mine.length === 0) {
    const ref = await db.collection(LESSON_PLANS).add({ ...PLAN, createdAt: now, updatedAt: now });
    console.log(`＋ 등록 - ${PLAN.title} (${ref.id})`);
  } else {
    const doc = mine[0];
    await doc.ref.set({ ...PLAN, updatedAt: now, quiz: FieldValue.delete() }, { merge: true });
    await doc.ref.update({ phaseLabels: PLAN.phaseLabels, activity: PLAN.activity });
    console.log(`↻ 갱신 - ${PLAN.title} (${doc.id})`);

    const live = await db
      .collection("classSessions")
      .where("lessonNo", "==", LESSON_NO)
      .where("status", "in", ["scheduled", "active"])
      .get();
    let applied = 0;
    for (const session of live.docs.filter((s) => (s.data() as { lessonPlanId?: string }).lessonPlanId === doc.id)) {
      const joined = await db.collection("attendance").where("sessionId", "==", session.id).limit(1).get();
      if (!joined.empty && !FORCE) {
        console.log(`· ${session.id} - 이미 학생이 들어와 있어 건드리지 않습니다 (--force 로 덮어쓸 수 있습니다)`);
        continue;
      }
      // status·phase·freeNavigation·출석·마음 체크인 여부(1-1 둘째 시간은 끔)·승인 모드는 건드리지 않는다
      const variant = variantFor(session.id);
      await session.ref.set(
        {
          title: PLAN.title,
          hideDoneButton: PLAN.hideDoneButton,
          // 1-1 4교시만 설문 링크를 얹는다. 다른 세션은 빈 목록으로 덮어 남은 값이 없게
          game: { ...PLAN.game, topLinks: variant.topLinks ?? [] },
          reflectionQuestions: variant.noReflection ? [] : PLAN.reflectionQuestions,
          reflectionAnswerKey: PLAN.reflectionAnswerKey,
          focusExempt: PLAN.focusExempt,
          phaseOrder: variant.phaseOrder,
          // 피드백 12: 교사 단추는 phaseOrder 단계(+마침)만. 기본 이름 단추(작품 감상·성찰·만들기 등)가 안 남게
          strictPhaseOrder: true,
        },
        { merge: true },
      );
      /*
       * 피드백 11(12/11 교사 "AI 검토 단계 삭제"): grill 문항이 있으면 교사 단추에 기본 이름 「AI 검토」로 뜬다.
       * grill 을 쓰는 세션(1-1 5교시 ③ 고친 게임 다시 해 보기)이 아니면 그 문항을 빼서 단추가 안 생기게 한다.
       */
      /*
       * 같은 까닭으로 1-1 4교시(① 만)는 build 문항이 「만들기」 단추로 떴다. 그래서 그 세션의 단계(phaseOrder)에
       * 없는 단계 문항은 모두 뺀다. 다 빠지면 교사 「① 감상」 단추가 안 생기므로(문항 0개면 감상 단추를 숨김)
       * 화면에 안 그려지는 감상 단계 안내 한 줄을 둔다(감상 전용 단계라 활동지가 안 뜬다).
       */
      const kept = WORKSHEET.filter((q) => variant.phaseOrder.includes(q.phase as LessonPhase));
      const activity = {
        ...PLAN.activity,
        /*
         * 12/11 1-1 4교시 긴급: 게임 보기 카드(CardNews)는 활동지 문항으로 칸을 그린다. 문항을 다 빼면 게임 이름·
         * 실행 단추가 안 떴다. 그래서 감상 카드 칸(이름·소개·게임)을 감상 단계(gallery) 문항으로 둔다
         * (감상 전용 단계라 학생에게 활동지로는 안 뜨고, 교사 단추도 안 생긴다).
         */
        worksheet:
          kept.length > 0
            ? kept
            : WORKSHEET.filter((q) => ["gu36_title", "gu36_howto", "gu36_html"].includes(q.key)).map((q) => ({
                ...q,
                phase: "gallery" as LessonPhase,
              })),
      };
      await session.ref.update({ phaseLabels: variant.phaseLabels, activity });
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log("단계(기본): 대기 → 기분 → ① 우리반 대표 게임하기 → ② 다른반 대표 게임하기(역할별) → ③ 마무리");
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});

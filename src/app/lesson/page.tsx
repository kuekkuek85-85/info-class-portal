"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { BrainImagePanel } from "@/components/brain-image-panel";
import { ContentView, type Content } from "@/components/content-view";
import { DonePortal } from "@/components/done-portal";
import { DrawBoard } from "@/components/draw-board";
import { GalleryView } from "@/components/gallery-view";
import { MoodPicker } from "@/components/mood-picker";
import { InfoDiaryView } from "@/components/info-diary-view";
import { MoodReportView } from "@/components/mood-report-view";
import { PortfolioView } from "@/components/portfolio-view";
import { QuizView, type QuizState } from "@/components/quiz-view";
import { ReviewView } from "@/components/review-view";
import { SiteFooter } from "@/components/site-footer";
import { useFocusTracker } from "@/hooks/use-focus-tracker";
import { LinkPromptModal } from "@/components/link-prompt-modal";
import { ProgressCheckModal } from "@/components/progress-check-modal";
import { RewardGameFrame } from "@/components/reward-game-frame";
import { ReviewDescModal } from "@/components/review-desc-modal";
import { RulesResultPanel } from "@/components/rules-result-panel";
import { WorksheetView, type WorksheetValue } from "@/components/worksheet-view";
import { artifactTitle } from "@/lib/artifact-title";
import {
  LESSON_PHASES,
  PHASE_LABELS,
  type DrawBackground,
  type LessonPhase,
  type RewardGame,
  type StepReviewConfig,
  type Stroke,
  type TextItem,
  type WorksheetQuestion,
} from "@/lib/types";
import { PriorFeedbackBanner, StepReviewPanel, StepReviewSubmit, useStepReview } from "@/components/step-review-panel";

/**
 * 오늘 수업 화면.
 *
 * 학생은 화면을 스스로 옮기지 못한다. 지금 어느 단계인지는 교사가 정하고, 학생 화면은
 * 그것을 따라간다. 30명이 제각각 다른 화면에 가 있으면 수업을 끌고 갈 수 없고,
 * 중1은 화면당 할 일이 하나여야 한다 (PRD 1, 3.2).
 */

export interface ActivityInfo {
  activityId: string;
  places: string[];
  year: number;
  worksheet: WorksheetQuestion[];
  /** 그림판에서 열어 보는 첨단 기술 낱말. 비면 단추가 안 생긴다 */
  techExamples?: string[];
  /** 출처 두 칸의 예시. 비면 활동지가 기본값(그림 활동 기준)을 쓴다 */
  sourceHints?: { site: string; ai: string } | null;
  /** 출처 두 칸을 아예 안 띄우는가. 안 오면 띄운다 (지금까지의 차시) */
  sourcesEnabled?: boolean;
  /**
   * 서로 구경하기를 여는가. 안 오면 연다 (지금까지의 차시).
   * 감정을 쓰는 차시는 false — 마음 이야기는 친구에게 보이지 않는다.
   */
  galleryEnabled?: boolean;
  /** '감상 전용' 단계: gallery 단계에서 그림/활동지 탭 없이 순수 감상만 띄운다(types.ts 참조) */
  galleryOnly?: boolean;
  /** 회고 뒤 그리기(wrapheal)에서 그림만 익명 감상을 연다(types.ts 참조) */
  healingGallery?: boolean;
  /** 친구에게 보여줄 답 칸(감상 노출 범위). 감상 단계의 활동지 탭 범위도 이걸로 좁힌다 */
  galleryAnswerKeys?: string[];
  /** 배정만 노출하는 동료 검토 차시인가 (되돌아가기의 단독 감상 단계 판단용). 안 오면 false */
  galleryAssignedOnly?: boolean;
  /** 그림 제목의 틀. 비면 "○○년의 △△" (artifact-title.ts) */
  artifactTitle?: string;
  /** 그림판 밑그림. "head" 면 머리 윤곽선을 획 밑에 깐다 */
  drawBackground?: DrawBackground | null;
  /** 그리기 단계를 손그림 대신 AI 이미지 생성으로 바꾼다 (8회기 뇌구조) */
  brainImage?: boolean;
  /** 회고 뒤 두 번째 그림판(백지) — 8회기 인생 그래프. 있으면 wrapheal 이 이 그림판만 띄운다 */
  secondDraw?: { heading: string; body: string; title: string; background?: DrawBackground } | null;
  /** 포트폴리오(지난 회기 돌아보기)를 wrapmap 단계에 띄운다 (8회기 성찰) */
  portfolio?: boolean;
    /** 돌아보기를 '8주·회기' 대신 '수업' 으로 부르는 차시 (portfolioSections) */
    portfolioNamed?: boolean;
    /** 돌아보기 묶음 단계 (정보 43차): 단계 → 묶음 이름. 그 단계에서 그 묶음만 띄운다 */
    portfolioSteps?: Partial<Record<LessonPhase, string>> | null;
    /** 장소 고르기 없이 바로 그림판 (안내는 그림판 위에) */
    drawSkipPlace?: boolean;
  /** 마음일기(마음 체크인 리포트)를 mooddiary 단계에 띄운다 (8회기) */
  moodReport?: boolean;
  /** mooddiary 단계에 마음일기 대신 「나의 정보 일기」 (정보 12/28) */
  infoDiary?: boolean;
  /** 성찰 단계 위 「선생님이 보내는 편지」 (정보 12/28) */
  teacherLetter?: string;
  /** 활동지를 그리기 앞에 두는가. 안 오면 그리기가 앞 (지금까지의 차시) */
  worksheetFirst?: boolean;
  /** 그리기 첫 화면(장소 고르기) 문구. 비면 기본값 */
  drawPrompt?: { heading: string; body: string };
  worksheetIntro?: { heading: string; body: string } | null;
  /** 감상 화면에서 부르는 말 ("이야기"). 비면 그림 여부로 정한다 */
  galleryNoun?: string;
  /** 왼쪽 활동지 탭 이름. 비면 "활동지 쓰기" */
  worksheetTabLabel?: string;
  /** 감상 탭 이름. 비면 "{galleryNoun} 감상" (예: "작품 감상"). 검토 활동에서 "앱 검토" 처럼 바꾼다 */
  galleryTabLabel?: string;
  /** 단계별 교사 검토(33차). 있으면 성찰에 검토 요청·단계 피드백이 뜨고, 게임은 교사 답으로 열린다 */
  stepReview?: StepReviewConfig | null;
  /** 화면 전체 복사·잘라내기·붙여넣기 막기(33차) */
  noClipboard?: boolean;
  /** noClipboard 를 이 단계에서만 (34차). 비면 모든 단계 */
  noClipboardPhases?: LessonPhase[];
}

interface LessonData {
  me: { studentId: string; name: string; classNo: number };
  session: {
    id: string;
    phase: LessonPhase;
    closed: boolean;
    lessonNo: number;
    title: string;
    /** 분반으로 여는 수업이면 그 이름 ("화요일 1기"). 있으면 반·차시 번호를 감춘다 */
    groupLabel?: string;
    /** 이 수업 전에 이미 통과한 학생인가 (12/2 35차) */
    prePassed?: boolean;
    /** 보충 세션의 part 고르기 (리포트 ① / 2부). 없으면 빈 배열 */
    parts?: { sessionId: string; label: string; current: boolean; forMe: boolean }[];
    moodCheckEnabled: boolean;
    game: Content;
    gameExplainer: Content;
    /** 보상 게임 — 성찰 제출 후(조건 충족 시) 상으로 뜬다 */
    rewardGame?: RewardGame;
    progress: Content;
    assessment: Content;
    video: Content;
    /** 영상 볼 때 띄울 "생각할 것". 비면 성찰 질문으로 물러난다 */
    videoPrompts?: string[];
    reflectionQuestions: string[];
    /** 성찰 화면에 함께 띄울 그림 (9차시 실천 수칙) */
    reflectionImage?: string;
    reflectionPublic: boolean;
    /** 학생이 지나온 단계로 되돌아갈 수 있는가 */
    freeNavigation?: boolean;
    /** 혼자 하는 보충 세션에서 처음 열 단계 (freeNavigation 이 켜졌을 때만) */
    freeStartPhase?: LessonPhase;
    /** "다 했어요 - 선생님께 알리기" 버튼 숨김 여부(24차~). 기본 false=보임 */
    hideDoneButton?: boolean;
    /** 접속 직후 앱 링크 제출 모달을 띄울 학번 목록. 비면 아무에게도 안 뜸 */
    linkPromptStudentIds?: string[];
    appLinkConfirm?: boolean;
    /** 단계 순서(차시가 정함). 되돌아가기 줄이 존중 — 여기 없는 단계(예: 기분)는 안 띄운다 */
    phaseOrder?: LessonPhase[];
    /** 이 차시에서만 쓰는 단계 이름 (되돌아가기 줄에 쓴다) */
    phaseLabels?: Partial<Record<LessonPhase, string>>;
    /** 라이브 발표 진행을 띄우는 단계 (hai7 은 grill). 이 단계는 활동지 대신 발표 화면 */
    presentationPhase?: LessonPhase;
    /** 문항과 선지만. 정답은 교사가 공개할 때 따로 내려온다 */
    quizQuestions: { prompt: string; choices: string[] }[];
    activity: ActivityInfo | null;
    date: string;
    period: number;
    classNo: number;
  };
  quiz: QuizState | null;
  myQuizAnswers: number[];
  mood: { mood: string; reason: string } | null;
  reflection: { answers: string[]; draft: boolean } | null;
  peers: { name: string; answers: string[] }[];
}

/**
 * 활동지 문항을 **그 단계 것만** 골라 띄우는 단계들.
 *
 * 한 시간에 여러 단계를 지나가는 차시가 쓴다. 활동지 하나에 다 넣으면 학생이 첫 칸에서
 * 붙잡혀 끝까지 못 간다.
 *
 * 컴포넌트 밖에 두는 이유: 활동지를 언제 받아 올지 정하는 효과가 이 값을 쓴다.
 * 안에 두면 그 효과에서 안 보인다.
 */
const STEP_PHASES: LessonPhase[] = [
  "wordquiz",
  "recheck",
  "problem",
  "mvp",
  "build",
  "grill",
  "emotion",
  // 회고 뒤에 오는 활동지 단계 (types.ts 의 LESSON_PHASES 참조)
  "wrapmap",
];

/** 입력이 멈춘 뒤 이만큼 지나면 임시저장한다. 종이 울려도 쓰던 내용이 남아야 한다. */
const AUTOSAVE_DELAY_MS = 1500;
/** 교사가 단계를 넘긴 것을 학생 화면이 알아채는 주기 */
const PHASE_POLL_MS = 4000;

/**
 * 마음 체크인 강제 관문.
 *
 * 교사가 되돌아가기(freeNavigation)를 끈 채 대기가 아닌 단계로 강제하면, 마음 체크인을 아직 안 낸
 * 학생이 그걸 건너뛰어 버린다. 그래서 **freeNav 가 꺼진 강제 이동일 때만**, 아직 이번 세션 마음
 * 체크인을 안 낸 학생(moodDone=false)을 강제 단계 대신 'mood' 로 돌린다. 체크인을 내면(moodDone=true)
 * 다음부터 그대로 강제 단계로 간다(세션당 1회). freeNav 가 켜진 평상시에는 관문이 없다(기존과 동일).
 *
 * 완료 판정은 오직 서버 moodEntries 기록(= payload.mood != null = moodSaved) 하나만 본다.
 */
function gatePhase(
  target: LessonPhase,
  opts: { free: boolean; moodEnabled: boolean; moodDone: boolean },
): LessonPhase {
  if (
    !opts.free &&
    opts.moodEnabled &&
    !opts.moodDone &&
    target !== "waiting" &&
    target !== "mood"
  ) {
    return "mood";
  }
  return target;
}

export default function LessonPage() {
  const router = useRouter();
  const [data, setData] = useState<LessonData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [phase, setPhase] = useState<LessonPhase>("waiting");
  const [closed, setClosed] = useState(false);
  const [showExplainer, setShowExplainer] = useState(false);
  const previousPhase = useRef<LessonPhase>("waiting");
  const explainerShown = useRef(false);

  const [mood, setMood] = useState("");
  const [moodReason, setMoodReason] = useState("");
  const [moodSaving, setMoodSaving] = useState(false);
  const [moodSaved, setMoodSaved] = useState(false);
  // 폴링 클로저가 '마음 체크인 완료' 최신값을 보도록 ref 로 미러링한다(상태만 보면 클로저에 갇힘).
  const moodSavedRef = useRef(false);

  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<number[]>([]);
  const [quizSaving, setQuizSaving] = useState(false);

  /**
   * 그림·활동지. 그리기 단계에 들어갈 때 한 번만 받아 온다.
   *
   * 수업 화면을 열 때 같이 받지 않는 이유: 그림은 획이 수천 개라 응답이 커진다.
   * 퀴즈만 하는 차시에서까지 그걸 내려받을 이유가 없다.
   */
  const [artifact, setArtifact] = useState<{
    place: string;
    year: number;
    strokes: Stroke[];
    texts: TextItem[];
    status: string;
    /** 서버가 마지막으로 받아들인 저장 순번 */
    saveRev: number;
    /** 뇌구조 AI 이미지 (8회기). 없으면 null */
    brainImage?: { dataUrl: string; at: number } | null;
  } | null>(null);
  /**
   * 두 번째 그림판(인생 그래프) — 8회기 wrapheal. 기본 그림(artifact)과 다른 슬롯
   * (activityId::graph) 에 저장된다. secondDraw 가 있는 차시에서만 받아 온다.
   */
  const [graphArtifact, setGraphArtifact] = useState<{
    strokes: Stroke[];
    texts: TextItem[];
    saveRev: number;
  } | null>(null);
  const [worksheet, setWorksheet] = useState<WorksheetValue>({
    answers: {},
    traits: [],
    sources: { site: "", ai: "" },
  });
  const [submitError, setSubmitError] = useState("");
  /** 지난 차시에 쓴 답. 활동지 위에 읽기 전용으로 뜬다 (5차시가 4차시 답에서 출발한다) */
  const [carried, setCarried] = useState<{
    heading: string;
    rows: { label: string; value: string }[];
  } | null>(null);
  const artifactLoaded = useRef(false);

  /**
   * 그리기 · 활동지 · 작품 감상 중 학생이 지금 보고 있는 쪽.
   *
   * 이 셋은 학생마다 진도가 다르다. 그림을 오래 그리는 학생이 있고, 글을 쓰다가
   * "아 그걸 안 그렸네" 하고 돌아가는 학생이 있고, 일찍 끝내고 남의 작품을 볼 학생이 있다.
   * 교사가 한꺼번에 넘기면 그중 한쪽은 반드시 끊긴다.
   *
   * 교사가 단계를 바꾸면 그쪽으로 옮겨 가고(수업 신호), 그 뒤로는 학생이 직접 오간다.
   */
  const [workTab, setWorkTab] = useState<"draw" | "worksheet" | "gallery">("draw");

  const [answers, setAnswers] = useState<string[]>([]);
  const [reflectionState, setReflectionState] = useState<"idle" | "saving" | "saved" | "done">(
    "idle",
  );
  /** 보상 게임이 열렸는가(성찰 제출 + 구현 제출 조건 충족) */
  const [rewardUnlocked, setRewardUnlocked] = useState(false);
  /** 제출이 빠진 구현 단계 안내 팝업 (null 이면 안 뜸) */
  const [rewardMissing, setRewardMissing] = useState<
    { label: string; phase: LessonPhase; submitted?: boolean }[] | null
  >(null);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaved = useRef("");
  const submitted = useRef(false);
  /** 성찰 공개 여부가 바뀌었는지 보려고 직전 값을 들고 있는다 */
  const wasPublic = useRef<boolean | null>(null);

  /**
   * 선생님이 「통과」를 준 학생인가.
   *
   * 통과를 받으면 이 수행평가는 끝난 것이라 활동지 대신 끝난 화면이 뜬다
   * (done-portal). 「고치기」를 받은 학생은 고쳐서 다시 내야 하므로 해당 없다.
   *
   * 값이 오는 곳은 둘이다 — 화면을 열 때 한 번 물어보고(이미 통과한 채로 들어온
   * 학생), 그 뒤에는 제출 칸이 자기 폴링으로 받은 것을 올려 준다. 따로 폴링을
   * 하나 더 두면 같은 문서를 두 번 읽게 된다 (PRD 10장 D2).
   */
  const [passInfo, setPassInfo] = useState<{ chips: string[]; note: string } | null>(null);

  /*
   * 「통과」면 켜고, 「고치기」면 끈다.
   *
   * 끄는 쪽도 있어야 한다 — 선생님이 통과를 잘못 줬을 때 같은 학생에게 고치기를 다시
   * 보내면 학생 화면이 활동지로 돌아와야 한다. 그것이 되돌리는 방법이다.
   */
  const handleFeedback = useCallback(
    (feedback: { verdict?: string; chips: string[]; note: string }) => {
      setPassInfo(
        feedback.verdict === "pass"
          ? { chips: feedback.chips ?? [], note: feedback.note ?? "" }
          : null,
      );
    },
    [],
  );

  /*
   * 끝난 화면에 있는 동안만 느리게 되묻는다.
   *
   * 통과가 뜨면 활동지가 사라지고, 활동지 안에 있던 제출 칸도 같이 사라진다 — 폴링을
   * 하던 자리가 그것이었다. 그대로 두면 선생님이 「고치기」로 되돌려도 그 학생만
   * 못 받고 계속 게임을 하게 된다.
   *
   * 30초는 제출 칸의 8초보다 훨씬 느슨하다. 이쪽은 기다리는 학생이 아니라 이미 끝난
   * 학생이라, 되돌리는 일이 드물고 몇십 초 늦어도 문제가 없다.
   */
  useEffect(() => {
    if (!passInfo) return;
    const id = setInterval(() => {
      void fetch("/api/student/submit", { cache: "no-store" })
        .then((r) => r.json())
        .then((body) => {
          if (body?.ok && body.teacherFeedback?.verdict !== "pass") setPassInfo(null);
        })
        .catch(() => undefined);
    }, 30_000);
    return () => clearInterval(id);
  }, [passInfo]);

  /** 교사가 "되돌아가기"를 켜 두었는가 */
  const [freeNav, setFreeNav] = useState(false);
  /** 단계별 교사 피드백(33차)을 받아 고치러 가는 중 - 교사가 되돌아가기를 꺼 둬도 지나온 단계로 갈 수 있다 */
  const reviewFreeRef = useRef(false);
  /** 단계별 교사 검토 상태(33차) - 성찰 위 패널과 성찰 아래 「선생님께 검토 받기」 가 함께 쓴다 */
  const stepReview = useStepReview(
    Boolean(data?.session.activity?.stepReview),
    data?.session.activity?.stepReview?.instantUnlock === true,
    data?.session.lessonNo ?? 0,
  );
  /**
   * 학생이 지금 보고 있는 단계.
   *
   * 기본은 교사가 정한 단계와 같다. 되돌아가기가 켜져 있을 때만 지나온 단계로 옮길 수
   * 있고, 그 뒤에도 교사가 단계를 넘기면 **따라가던 학생만** 함께 넘어간다.
   * 되돌아가서 보완하는 중인 학생을 끌고 가면 하던 일이 끊긴다.
   */
  const [viewPhase, setViewPhase] = useState<LessonPhase>("waiting");

  /*
   * 라이브 발표 진행 — 교사가 추첨한 발표 순서와 현재 발표자. /api/student/phase 폴링으로 받는다.
   * presenterIndex: -1 순서 확인 화면 · 0..n-1 그 발표자 차례 · n 이상 종료.
   */
  const [presenters, setPresenters] = useState<{ studentId: string; name: string }[]>([]);
  const [presenterIndex, setPresenterIndex] = useState<number>(-1);

  /*
   * 화면을 벗어난 시간을 잰다. 수업이 끝난 뒤에는 세지 않는다.
   *
   * 배너를 띄우는 것이 이 기능 효과의 대부분이다 — "기록되고 있다"를 학생이 체감하는
   * 순간 이탈 자체가 준다. 그래서 문구를 비난조로 쓰지 않는다. 감시가 아니라 피드백이다.
   */
  /** 이 차시에서만 이탈을 세지 않을 단계 (4차시 AI 관상 체험처럼 새 창으로 나가는 활동) */
  const [focusExempt, setFocusExempt] = useState<LessonPhase[]>([]);
  const awayNotice = useFocusTracker(phase, !closed, focusExempt);
  /** 이미 닫은 배너의 일련번호. 렌더 중에 계산하고, 효과는 시간이 지나면 닫기만 한다 */
  const [awayDismissed, setAwayDismissed] = useState(0);
  const awayShown =
    awayNotice && awayNotice.seq > awayDismissed ? awayNotice.ms : null;

  useEffect(() => {
    if (!awayNotice || awayNotice.seq <= awayDismissed) return;
    const timer = setTimeout(() => setAwayDismissed(awayNotice.seq), 6000);
    return () => clearTimeout(timer);
  }, [awayNotice, awayDismissed]);

  /**
   * 친구들 성찰만 다시 받아 온다.
   *
   * 수업 내용을 통째로 다시 불러오면(load) 지금 쓰고 있는 답까지 서버 값으로 덮인다.
   * 여기서는 공개 여부와 친구 글만 갈아 끼운다.
   */
  const refreshPeers = useCallback(async () => {
    const response = await fetch("/api/student/lesson");
    const result = await response.json();
    if (!result.ok) return;

    setData((prev) =>
      prev
        ? {
            ...prev,
            peers: result.peers ?? [],
            session: { ...prev.session, reflectionPublic: result.session.reflectionPublic },
          }
        : prev,
    );
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const response = await fetch("/api/student/lesson");
      const result = await response.json();
      if (cancelled) return;

      if (!result.ok) {
        // 세션 만료 — 코드부터 다시 받는다
        router.replace("/");
        setLoadError(result.message ?? "");
        return;
      }

      const payload = result as LessonData;
      setData(payload);
      setPhase(payload.session.phase);
      // 마음 체크인 관문 — freeNav off + 미완료면 강제 단계 대신 'mood' 로(gatePhase).
      setViewPhase(
        gatePhase(
          payload.session.freeNavigation && payload.session.freeStartPhase
            ? payload.session.freeStartPhase
            : payload.session.phase, {
          free: Boolean(payload.session.freeNavigation),
          moodEnabled: payload.session.moodCheckEnabled,
          moodDone: Boolean(payload.mood),
        }),
      );
      setFreeNav(Boolean(payload.session.freeNavigation));
      if (payload.session.phase === "worksheet") setWorkTab("worksheet");
      if (payload.session.phase === "gallery") setWorkTab("gallery");
      /*
       * 먼저 정하고 그리는 차시는 활동지부터 연다.
       *
       * 탭 차례만 바꾸고 처음 열리는 탭을 그대로 두면, 화면은 그림판인데 왼쪽 단추가
       * 활동지인 상태가 된다 — 학생은 자기가 어디 있는지부터 헷갈린다.
       */
      if (payload.session.activity?.worksheetFirst) setWorkTab("worksheet");

      /*
       * 이미 통과를 받은 채로 들어온 학생.
       *
       * 화면을 다시 열거나 다음 시간에 들어와도 끝난 화면이 나와야 한다. 제출 문항이
       * 있는 차시에서만 물어본다 — 없는 차시에서는 판정이라는 것 자체가 없다.
       */
      if ((payload.session.activity?.worksheet ?? []).some((q) => q.kind === "submit")) {
        void fetch("/api/student/submit", { cache: "no-store" })
          .then((r) => r.json())
          .then((body) => {
            const fb = body?.ok ? body.teacherFeedback : null;
            if (fb?.verdict === "pass") setPassInfo({ chips: fb.chips ?? [], note: fb.note ?? "" });
          })
          .catch(() => undefined);
      }
      previousPhase.current = payload.session.phase;
      setClosed(payload.session.closed);
      setMood(payload.mood?.mood ?? "");
      setMoodReason(payload.mood?.reason ?? "");
      setMoodSaved(Boolean(payload.mood));
      moodSavedRef.current = Boolean(payload.mood);
      setQuiz(payload.quiz);
      setQuizAnswers(payload.myQuizAnswers ?? []);

      const count = payload.session.reflectionQuestions.length;
      const initial = Array.from({ length: count }, (_, i) => payload.reflection?.answers[i] ?? "");
      setAnswers(initial);
      lastSaved.current = JSON.stringify(initial);
      if (payload.reflection && !payload.reflection.draft) {
        submitted.current = true;
        setReflectionState("done");
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // 교사가 넘긴 단계를 따라간다
  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    // 세션 내 불변 — 관문 판정용(중첩 async 안에서 data 가 null 로 넓어지는 것 방지)
    const moodEnabled = data.session.moodCheckEnabled;
    const writeFirst = Boolean(data.session.activity?.worksheetFirst && data.session.activity?.drawSkipPlace);

    async function tick() {
      const response = await fetch("/api/student/phase");
      const result = await response.json();
      if (cancelled || !result.ok) return;

      const next = result.phase as LessonPhase;
      // 대기(게임)에서 수업으로 넘어가는 순간 한 번만 원리 설명을 띄운다.
      // 게임으로만 끝나면 남는 게 없다.
      if (previousPhase.current === "waiting" && next !== "waiting" && !explainerShown.current) {
        explainerShown.current = true;
        setShowExplainer(true);
      }
      /*
       * 교사가 그리기·활동지·작품 감상 사이를 옮기면 학생 화면도 그쪽을 편다.
       * 그 뒤로는 학생이 알아서 오간다 — 신호는 주되 붙잡아 두지는 않는다.
       */
      if (
        next !== previousPhase.current &&
        (next === "draw" || next === "worksheet" || next === "gallery")
      ) {
        // 적고 나서 그리는 손그림 차시는 활동지부터 편다 (장소 고르기가 없어 바로 빈 그림판이 뜨기 때문)
        setWorkTab(next === "draw" && writeFirst ? "worksheet" : next);
      }
      /*
       * 따라가던 학생만 함께 넘어간다.
       *
       * 되돌아가서 보완하는 중인 학생을 끌고 가면 하던 일이 그 자리에서 끊긴다.
       * 대신 화면에 "선생님은 지금 ○○" 를 띄워 두어 언제든 따라붙을 수 있게 한다.
       */
      // 이전 단계를 지금 잡아 둔다. 업데이터는 나중에 돌 수 있어, ref 를 직접 읽으면
      // 아래 줄에서 이미 next 로 바뀐 값과 비교하게 되어 따라가던 학생도 안 넘어간다.
      const followed = previousPhase.current;
      setViewPhase((current) => (current === followed ? next : current));
      previousPhase.current = next;

      // 되돌아가기가 꺼지면 모두 교사 단계로 모인다 — 단, 마음 체크인 미완료자는 먼저 'mood' 로 보낸다.
      // 단계별 교사 피드백(33차)을 받은 학생은 고치러 그 단계로 갈 수 있어야 해서 되돌아가기를 연다.
      const free = Boolean(result.freeNavigation) || reviewFreeRef.current;
      if (!free)
        setViewPhase(
          gatePhase(next, {
            free: false,
            moodEnabled,
            moodDone: moodSavedRef.current,
          }),
        );
      setFreeNav(free);
      setFocusExempt((result.focusExempt as LessonPhase[] | undefined) ?? []);

      setPhase(next);
      setClosed(Boolean(result.closed));
      // 문항 이동·정답 공개도 같은 응답에 실려 온다 (퀴즈 전용 폴링을 만들지 않는다)
      setQuiz((result.quiz as QuizState | null) ?? null);
      // 라이브 발표 진행 — 교사의 추첨·다음 넘김을 따라온다 (같은 응답에 실려 온다)
      setPresenters(
        (result.presenters as { studentId: string; name: string }[] | undefined) ?? [],
      );
      setPresenterIndex(typeof result.presenterIndex === "number" ? result.presenterIndex : -1);

      /*
       * 교사가 "성찰 서로 공개"를 켜는 순간 친구들 글을 받아 온다.
       *
       * 예전에는 이 값이 첫 화면을 열 때 한 번만 내려와서, 교사가 공개를 눌러도 학생이
       * 새로고침하기 전에는 아무 일도 일어나지 않았다. 30분 수업에서 28명에게
       * "새로고침하세요"를 시키는 것은 사실상 그 활동을 접는 것과 같다.
       *
       * 친구 글 자체를 4초마다 받지는 않는다 — 그러면 성찰 문서를 분당 만 건씩 읽는다.
       * 켜지고 꺼지는 순간에만 한 번 받아 온다.
       */
      const nowPublic = Boolean(result.reflectionPublic);
      if (wasPublic.current !== null && wasPublic.current !== nowPublic) {
        void refreshPeers();
      }
      wasPublic.current = nowPublic;
    }

    // 한 번 즉시 불러 발표 진행 화면이 4초 기다리지 않고 바로 채워지게 한다
    void tick();
    const timer = setInterval(() => void tick(), PHASE_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [data, refreshPeers]);

  const saveReflection = useCallback(async (next: string[], submit: boolean) => {
    // 예약된 자동저장을 먼저 취소한다. 제출 직후 늦게 도착한 임시저장이
    // 제출 완료 상태를 초안으로 되돌리는 것을 막는다.
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
    }
    if (submit) submitted.current = true;

    setReflectionState("saving");
    const response = await fetch("/api/student/reflection", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers: next, draft: !submitted.current }),
    });
    const result = await response.json();

    if (result.ok) {
      lastSaved.current = JSON.stringify(next);
      setReflectionState(result.draft ? "saved" : "done");
    } else {
      setReflectionState("idle");
    }
  }, []);

  // 입력 중 자동 임시저장 (PRD 3.4)
  useEffect(() => {
    if (!data || closed) return;
    if (JSON.stringify(answers) === lastSaved.current) return;

    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      void saveReflection(answers, false);
    }, AUTOSAVE_DELAY_MS);

    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [answers, closed, data, saveReflection]);

  /*
   * 그림·활동지를 처음 필요할 때 받아 온다 (한 번만).
   *
   * **교사 단계가 아니라 학생이 보고 있는 단계로 판단한다.** 예전에는 교사가 그리기나
   * 활동지 단계를 켜 두었을 때만 받았는데, 감상 단계에서는 그림·활동지 탭이 그대로
   * 보인다(isWorkPhase 에 gallery 가 들어 있다). 그래서 감상 중에 자기 활동지로
   * 돌아간 학생에게 "활동지를 준비하고 있어요" 가 영원히 떠 있었다 —
   * 받아 오는 요청이 아예 나가지 않으니 기다려도 바뀌지 않는다.
   *
   * 되돌아가기를 켜 두면 성찰 단계에서도 활동지로 갈 수 있으므로, 단계 이름을 하나씩
   * 나열하는 대신 "그리기 이후" 로 잡는다. 그 앞 단계(퀴즈·영상)에서는 여전히 안 받는다.
   */
  useEffect(() => {
    if (!data?.session.activity) return;
    /*
     * 기준점은 **활동지 문항을 띄우는 단계 중 가장 앞의 것**이다.
     *
     * 처음에는 "그리기" 였다. 선택과목 단계(problem·mvp·build·grill)가 그리기보다
     * 앞에 있어서 "문제 정의" 로 당겼는데, 마음 톡톡이 기분 체크 바로 뒤에 활동지
     * 단계를 두면서(wordquiz·recheck) 그것도 늦어졌다 — 퀴즈 화면이 "준비하고
     * 있어요" 에서 안 넘어갔다.
     *
     * 그래서 이름을 박지 않고 STEP_PHASES 중 목록에서 가장 앞선 것을 쓴다.
     * 단계를 또 늘려도 여기를 같이 고칠 필요가 없다.
     */
    const earliest = Math.min(
      ...STEP_PHASES.map((item) => LESSON_PHASES.indexOf(item)),
      LESSON_PHASES.indexOf("draw"),
    );
    const reached = (item: LessonPhase) => LESSON_PHASES.indexOf(item) >= earliest;
    /*
     * 대기 화면이 학생 본인 답을 써야 하는 차시(발표 리허설: game.url="answer:slides_url")는
     * 대기 단계에서도 활동지를 받아 와야 한다. 안 그러면 worksheet.answers 가 비어 있어
     * 발표 자료 링크가 "없음"으로 뜬다(진로탐색 7차 발표 리허설).
     */
    const needsAnswerInWaiting = (data?.session.game?.url ?? "").startsWith("answer:");
    if (!reached(phase) && !reached(viewPhase) && !needsAnswerInWaiting) return;
    if (artifactLoaded.current) return;
    artifactLoaded.current = true;

    let cancelled = false;
    async function loadArtifact() {
      const response = await fetch("/api/student/artifact");
      const result = await response.json();
      if (cancelled || !result.ok) return;

      setArtifact({
        place: result.artifact.place,
        year: result.artifact.year,
        strokes: result.artifact.strokes,
        texts: result.artifact.texts,
        status: result.artifact.status,
        saveRev: result.artifact.saveRev ?? 0,
        brainImage: result.artifact.brainImage ?? null,
      });
      setWorksheet({
        answers: result.artifact.answers ?? {},
        traits: result.artifact.traits ?? [],
        sources: result.artifact.sources ?? { site: "", ai: "" },
      });
      setCarried(result.carried ?? null);

      // 두 번째 그림판(인생 그래프)이 있는 차시면 그 슬롯 그림도 받아 온다
      if (data?.session.activity?.secondDraw) {
        const graphRes = await fetch("/api/student/artifact?slot=graph");
        const graph = await graphRes.json();
        if (!cancelled && graph.ok) {
          setGraphArtifact({
            strokes: graph.artifact.strokes ?? [],
            texts: graph.artifact.texts ?? [],
            saveRev: graph.artifact.saveRev ?? 0,
          });
        }
      }
    }

    void loadArtifact();
    return () => {
      cancelled = true;
    };
  }, [data, phase, viewPhase]);

  async function choosePlace(place: string) {
    setArtifact((prev) => (prev ? { ...prev, place } : prev));
    await fetch("/api/student/artifact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ place }),
    });
  }

  async function submitArtifact() {
    setSubmitError("");
    const response = await fetch("/api/student/artifact/submit", { method: "POST" });
    const result = await response.json();

    if (!result.ok) {
      setSubmitError(result.message ?? "제출하지 못했어요.");
      return;
    }
    setArtifact((prev) => (prev ? { ...prev, status: "submitted" } : prev));
  }

  /*
   * 성찰 제출 — 누르면 성찰을 저장하고, 보상 게임(rewardGame)이 있으면 조건(requires)을 본다.
   * 구현 1·2·3단계 제출 칸이 다 채워졌으면 게임을 연다(rewardUnlocked). 빠진 게 있으면 그 단계
   * 안내 팝업(rewardMissing)을 띄운다 — 학생은 거기서 그 단계로 바로 갈 수 있다. (요청: 17차)
   */
  async function handleReflectionSubmit() {
    await saveReflection(answers, true);
    // 단계별 교사 검토 차시(33차)는 게임을 선생님 답으로 연다(StepReviewPanel) - 여기서는 성찰 저장만.
    if (session.activity?.stepReview) return;
    const reward = session.rewardGame;
    if (!reward) return;

    /*
     * 게임은 '제출' 이 아니라 'AI 채점 통과' 로 연다 — 별표 코드를 그대로 붙여넣어 내는 것을 막는다.
     * 서버 진실(활동지 재조회)로 본다(클라이언트 값 조작 방지). 실패하면 로컬 값으로 물러난다.
     */
    let latest = worksheet.answers;
    try {
      const res = await fetch("/api/student/artifact");
      const body = await res.json();
      if (body.ok && body.artifact) latest = body.artifact.answers ?? {};
    } catch {
      // 네트워크 실패 — 로컬 값으로 판단
    }
    const ok = (req: { key: string; submitted?: boolean }): boolean => {
      const raw = latest[req.key];
      // submitted:true — 'AI 채점' 이 아니라 '제출(비어있지 않음)' 만 본다 (공유 링크 제출칸 등)
      if (req.submitted) return Boolean(raw && raw.trim());
      // 기본 — AI 채점 통과(verdict good). 별표 코드를 그대로 붙여넣는 것을 막는다.
      if (!raw) return false;
      try {
        return (
          (JSON.parse(raw) as { feedback?: { verdict?: string } })?.feedback?.verdict === "good"
        );
      } catch {
        return false;
      }
    };
    const missing = (reward.requires ?? []).filter((req) => !ok(req));
    if (missing.length > 0) {
      setRewardUnlocked(false);
      setRewardMissing(
        missing.map((req) => ({ label: req.label, phase: req.phase, submitted: req.submitted })),
      );
    } else {
      setRewardMissing(null);
      setRewardUnlocked(true);
    }
  }

  async function pickQuizChoice(choiceIndex: number) {
    if (!quiz) return;
    // 전체 배열 기준 번호로 저장한다 — 집계(quiz-stats)가 글로벌 인덱스로 세므로 단계가
    // 달라도 어긋나지 않는다.
    const questionIndex = quiz.globalIndex;
    // 이미 고른 문항이면 아무 일도 하지 않는다 (서버에서도 다시 막는다)
    if ((quizAnswers[questionIndex] ?? -1) >= 0) return;

    // 화면을 먼저 잠근다. 응답을 기다리는 1초 사이에 다른 선지를 누르는 일이 잦다.
    setQuizAnswers((prev) => {
      const next = [...prev];
      while (next.length <= questionIndex) next.push(-1);
      next[questionIndex] = choiceIndex;
      return next;
    });
    setQuizSaving(true);

    const response = await fetch("/api/student/quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionIndex, choiceIndex }),
    });
    const result = await response.json();
    setQuizSaving(false);

    // 저장이 실패했으면 잠금을 풀어 다시 고를 수 있게 한다
    if (!result.ok) {
      setQuizAnswers((prev) => {
        const next = [...prev];
        next[questionIndex] = -1;
        return next;
      });
    }
  }

  async function submitMood() {
    setMoodSaving(true);
    const response = await fetch("/api/student/mood", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mood, reason: moodReason }),
    });
    const result = await response.json();
    setMoodSaving(false);
    if (result.ok) {
      setMoodSaved(true);
      moodSavedRef.current = true;
      // 관문을 통과한 순간, freeNav off 로 'mood' 에 붙잡혀 있었으면 교사 강제 단계로 바로 이동
      // (안 해도 다음 폴링에 자동 이동하지만, 즉각 넘어가게 한다).
      if (!freeNav && viewPhase === "mood" && phase !== "mood") setViewPhase(phase);
    }
  }

  if (loadError) {
    return (
      <main className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted">
        {loadError}
      </main>
    );
  }

  if (!data) {
    return (
      <main className="flex flex-1 items-center justify-center p-6 text-sm text-muted">
        불러오는 중…
      </main>
    );
  }

  const { session, me } = data;

  /*
   * 학생이 스스로 오갈 수 있는 구간.
   *
   * 교사가 셋 중 어느 단계를 켜 두었든 학생은 그림 · 활동지 · 작품 감상을 오간다.
   * 빨리 끝낸 학생을 붙잡아 두면 떠들고, 아직 그리는 학생을 갤러리로 끌고 가면 못 끝낸다.
   */
  const isWorkPhase =
    viewPhase === "draw" ||
    viewPhase === "worksheet" ||
    viewPhase === "gallery" ||
    // 회고 뒤에서 그림판을 여는 차시 (마음 톡톡 3회기의 힐링 스페이스)
    viewPhase === "wrapheal";

  /** 이 차시에 그리기가 있는가. 장소가 하나도 없으면 글만 쓰는 활동이다 */
  const canDraw = (session.activity?.places.length ?? 0) > 0;

  /*
   * 끝난 화면으로 바꿔 끼울 자리.
   *
   * 기분 체크와 회고는 그대로 둔다 — 통과한 학생도 오늘 기분은 고르고 회고는 쓴다.
   * 바뀌는 것은 그 사이, 수행평가를 하는 화면뿐이다.
   */
  const showDone =
    Boolean(passInfo) &&
    !["waiting", "mood", "reflection", "done"].includes(viewPhase);

  /** 끝난 학생에게 줄 게임. 제출 문항에 적어 둔다 (types.ts 의 doneLinks) */
  const doneGames =
    (session.activity?.worksheet ?? []).find((q) => q.kind === "submit")?.doneLinks ?? [];

  /**
   * 서로 구경하기를 여는가.
   *
   * 감정을 쓰는 차시(마음 톡톡)는 막는다. 활동지에 "최근 있었던 일" 과 그때의 감정이
   * 들어가는데, 그건 성찰 글과 같은 등급이라 친구에게 보이면 안 된다.
   */
  /*
   * 회고 뒤 그리기(wrapheal)에서는 감상 탭을 안 만든다.
   *
   * 그 자리는 자기 공간을 그리는 활동이라 서로 볼 것이 아니고, 앞에서 이미 감상을
   * 끝낸 뒤다. 탭이 남아 있으면 그리다 말고 그리로 새고, 돌아올 이유가 없다.
   */
  /*
   * 감상(gallery) 탭을 언제 띄우는가.
   *
   * 그리기 차시는 그림 · 활동지 · 감상을 자유롭게 오가야 해서(위 주석), 어느 작업 단계에서든
   * 감상 탭을 띄운다. 하지만 공유 답을 딱 집어 여는 차시(galleryAnswerKeys 지정 — 마음 톡톡
   * 6·7회기)는 감상을 **전용 감상(gallery) 단계에서만** 한다. 그 밖의 쓰기 단계(게임 후 돌아보기
   * 등)에서 감상 탭이 뜨면, 쓰기만 하면 되는 자리에 군더더기가 된다(교사 요청).
   */
  const scopedGallery = (session.activity?.galleryAnswerKeys?.length ?? 0) > 0;
  /*
   * 힐링 스페이스(wrapheal) 그림 익명 감상 — 이 단계에 한해 감상 탭을 연다(healingGallery).
   * 기본은 지금까지대로 wrapheal 에 감상 탭이 없다.
   */
  const healingShare = viewPhase === "wrapheal" && session.activity?.healingGallery === true;
  const canShare =
    session.activity?.galleryEnabled !== false &&
    (viewPhase !== "wrapheal" || healingShare) &&
    (!scopedGallery || viewPhase === "gallery" || healingShare);

  /*
   * '감상 전용' 단계(galleryOnly) — gallery 단계에서 그림/활동지 탭 없이 순수 감상만 띄운다.
   * 마음 톡톡 3회기의 '지난 차시 감정 캐릭터 감상' 단계가 그렇다(그리기는 힐링 스페이스 단계에만).
   */
  const pureGallery = viewPhase === "gallery" && session.activity?.galleryOnly === true;

  /** 활동지를 그리기 앞에 두는 차시인가 (ActivityContent 의 worksheetFirst) */
  const worksheetFirst = Boolean(session.activity?.worksheetFirst);

  /*
   * 회고 뒤 두 번째 그림판(백지) 단계인가 — 8회기 인생 그래프.
   *
   * 이 단계에서는 탭(그림/활동지/감상) 없이 두 번째 그림판 하나만 띄운다. 그래서
   * 아래 탭 줄과 세 탭 블록을 모두 건너뛰고(!inGraphDraw), 전용 그림판을 그린다.
   */
  const inGraphDraw =
    isWorkPhase && !showDone && viewPhase === "wrapheal" && Boolean(session.activity?.secondDraw);

  /*
   * 뇌구조(8회기 draw) — 활동지와 이미지 패널을 한 화면으로 합친다(탭 없이).
   *
   * 활동지(내용·감정·색·마음 크기)를 쓰고, 바로 그 아래에서 [뇌구조 이미지 만들기] 를
   * 누르는 하나의 흐름이다. 탭으로 나누면 학생이 둘을 오가느라 흐름이 끊긴다(교사 요청).
   * brainImage 차시(뇌구조)에서만 합치고, 다른 그리기 차시는 지금까지처럼 탭을 쓴다.
   */
  const brainMerged =
    isWorkPhase &&
    !showDone &&
    !inGraphDraw &&
    viewPhase === "draw" &&
    Boolean(session.activity?.brainImage);

  /*
   * 실제로 보여 줄 탭.
   *
   * 그리기가 없는 차시에서는 그리기 탭에 머무를 수 없다. 교사가 "그리기" 단계를 눌러도
   * 마찬가지다 — 4차시처럼 글만 쓰는 활동에서 그리기로 보내면 고를 장소가 없는 빈
   * 화면이 뜬다. 렌더할 때 걸러 내는 편이 상태를 고쳐 쓰는 것보다 단순하다.
   */
  const activeTab = pureGallery
    ? "gallery"
    : (!canDraw && workTab === "draw") || (!canShare && workTab === "gallery")
      ? "worksheet"
      : workTab;

  /*
   * 그림이 없는 차시에서는 "작품" 대신 "활동지"라고 부른다.
   * 글만 쓰는 활동인데 "작품 감상"이라고 하면 학생이 그림을 찾는다.
   */
  /*
   * 차시가 정한 이름이 있으면 그것을 쓴다. 감정을 나누는 활동에 "친구 활동지" 라고
   * 하면 서로 숙제 검사하는 것처럼 읽힌다.
   */
  const workNoun = session.activity?.galleryNoun || (canDraw ? "작품" : "활동지");

  /**
   * 단계 하나에서 보여줄 활동지 문항.
   *
   * 선택과목은 한 시간에 문제 정의 · MVP · 만들기 · AI 검토를 차례로 지난다. 문항에
   * 적힌 단계가 지금 보고 있는 단계와 같은 것만 남긴다 — 활동지 하나에 다 넣으면
   * 학생이 첫 칸에서 붙잡혀 끝까지 못 간다.
   *
   * 단계를 안 적은 문항은 지금까지처럼 활동지 단계에 나온다.
   */
  const questionsFor = (item: LessonPhase) =>
    (session.activity?.worksheet ?? []).filter(
      (q) => (q.phase ?? "worksheet") === item,
    );
  const stepQuestions = STEP_PHASES.includes(viewPhase) ? questionsFor(viewPhase) : [];

  /*
   * 라이브 발표 진행 모드. presentationPhase 단계를 보고 있으면, 활동지 대신
   * "현재 발표자 + 그 발표자용 동료평가"를 그린다. 내 차례면 발표 안내를 띄운다.
   */
  const presentationPhase = session.presentationPhase;
  const inPresentation = presentationPhase != null && viewPhase === presentationPhase;
  const currentPresenter =
    presenterIndex >= 0 && presenterIndex < presenters.length ? presenters[presenterIndex] : null;
  const iAmPresenter = !!currentPresenter && currentPresenter.studentId === me.studentId;
  const mySlidesRaw = (worksheet.answers.slides_url ?? "").trim();
  const mySlides = mySlidesRaw
    ? /^https?:\/\//i.test(mySlidesRaw)
      ? mySlidesRaw
      : "https://" + mySlidesRaw
    : "";
  // 현재 발표자 1명에 대한 동료평가 문항(rows, 한 줄). 답은 answers["pe_<발표자학번>"] 에 저장된다.
  const evalQuestions: WorksheetQuestion[] =
    currentPresenter && !iAmPresenter
      ? [
          {
            key: `pe_${currentPresenter.studentId}`,
            phase: presentationPhase,
            label: `${currentPresenter.name} 발표 평가`,
            hint: "내용 이해·아이디어 유용성은 3점(3 잘함 · 1 아쉬움), 건설적 피드백은 글로 적어요.",
            kind: "rows",
            maxRows: 1,
            rowColumns: [
              { key: "content", label: "내용 이해", emojis: ["1", "2", "3"] },
              { key: "idea", label: "아이디어 유용성", emojis: ["1", "2", "3"] },
              { key: "feedback", label: "건설적 피드백", placeholder: "잘한 점 + 더 좋아지려면" },
            ],
            maxLength: 1000,
          },
        ]
      : [];

  /**
   * 제출 단추를 띄울 단계 — 이 차시에서 학생이 **마지막으로 무언가를 하는** 곳.
   *
   * 처음에는 "grill 이면 띄운다" 로 박아 두었다가, grill 이 없는 차시(마음 톡톡)에서
   * 단추가 어느 화면에도 안 나왔다. 그래서 쪼갠 단계 중 마지막을 찾게 고쳤는데, 이번에는
   * **그 뒤에 그리기가 오는 차시**에서 단추가 가운데에 섰다 — 마음 톡톡 3회기가 그랬다.
   * 감정 지도에 「다 했어요」 가 떴고, 그 단계에서는 장소를 아직 안 골랐으므로 누른 학생
   * 전원이 "먼저 장소를 골라 주세요" 를 봤다. 아무도 낼 수 없었다.
   *
   * 그래서 쪼갠 단계와 활동지·그리기를 **한 줄로 놓고** 그중 마지막을 고른다. 이 규칙으로
   * 바뀌는 차시는 3회기 하나뿐이고(감정 지도 → 힐링 스페이스), 그 자리에서는 장소도
   * 그림도 이미 있으므로 검사에 걸리지 않는다.
   */
  const finalWorkPhase = [...LESSON_PHASES].reverse().find((item) => {
    if (STEP_PHASES.includes(item)) return questionsFor(item).length > 0;
    // 회고 뒤에 그리기를 두는 차시는 그쪽이 그리기 자리다 (backPhases 의 wrapDraw 와 같은 기준)
    if (item === "wrapheal") return questionsFor("wrapheal").length > 0;
    if (item === "draw") {
      return questionsFor("wrapheal").length === 0 && (session.activity?.places.length ?? 0) > 0;
    }
    if (item === "worksheet") return questionsFor("worksheet").length > 0;
    return false;
  });

  /**
   * 활동지 탭(그리기·활동지·감상 묶음)에 띄울 문항.
   *
   * 이 자리는 지금까지 **문항 전부**를 그렸다. 단계를 쪼개 쓰는 차시가 문항을 전부
   * 단계에 배정해 두었기 때문에 그래도 문제가 없었다 — 활동지 단계에 남는 문항이
   * 하나도 없어서, 이 화면은 "지금까지 쓴 것 전체를 훑어보는 곳" 으로만 쓰였다.
   *
   * 활동지 단계와 쪼갠 단계를 **함께** 쓰는 차시(마음 톡톡)가 생기면서 그 전제가
   * 깨졌다. 감정 렌즈까지 활동지 화면에 한꺼번에 떠서, 글을 쓰기도 전에 AI 추측을
   * 먼저 보게 됐다 — 순서가 곧 설계인 수업에서 이건 활동 자체를 무너뜨린다.
   *
   * 그래서 **활동지 단계에 배정된 문항이 있으면 그것만** 그린다. 하나도 없는 차시
   * (인간과 인공지능)에서는 지금까지처럼 전부 그려, 훑어보는 쓰임이 그대로 남는다.
   */
  /** 영상 화면에 띄울 "생각할 것". 차시가 안 정했으면 지금까지처럼 성찰 질문을 쓴다 */
  const videoPrompts =
    session.videoPrompts && session.videoPrompts.length > 0
      ? session.videoPrompts
      : session.reflectionQuestions;

  /*
   * 그리기 옆 「활동지 쓰기」 탭에 무엇을 띄울지.
   *
   * 회고 뒤 그리기 단계(wrapheal)에서는 그 단계 문항을 띄운다. 그 자리는 앞의
   * 활동지와 다른 활동이라, worksheet 문항을 그대로 띄우면 앞에서 끝낸 것이
   * 다시 나온다 (마음 톡톡 3회기의 「나의 감정 쓰기」가 그랬다).
   */
  /*
   * 감상(gallery) 단계의 '활동지 쓰기' 탭에는, 감상 대상(galleryAnswerKeys 로 공유하는 답)을
   * 만든 **그 활동의 문항만** 띄운다. 감상을 한 활동에만 좁게 건 차시(마음 톡톡 6회기 — 캘리그래피
   * 이미지 한 칸만 감상)에서 활동지 탭에 모든 활동이 다 뜨던 것을 그 활동 하나로 좁힌다.
   * 공유 키가 여러 단계에 걸친 차시(인간과 인공지능 5차 등)는 galleryScopePhase 가 없어 지금까지처럼
   * 전체를 훑는다 — 영향 없음.
   */
  const galleryScopePhase = (() => {
    const keys = session.activity?.galleryAnswerKeys;
    if (!keys || keys.length === 0) return undefined;
    const items = session.activity?.worksheet ?? [];
    const phases = new Set(
      keys.map((k) => (items.find((q) => q.key === k)?.phase ?? "worksheet") as LessonPhase),
    );
    return phases.size === 1 ? ([...phases][0] as LessonPhase) : undefined;
  })();

  const plainWorksheetQuestions =
    viewPhase === "wrapheal" && questionsFor("wrapheal").length > 0
      ? questionsFor("wrapheal")
      : viewPhase === "gallery" && galleryScopePhase && questionsFor(galleryScopePhase).length > 0
        ? questionsFor(galleryScopePhase)
        : questionsFor("worksheet").length > 0
          ? questionsFor("worksheet")
          : (session.activity?.worksheet ?? []);

  /**
   * 되돌아갈 수 있는 단계 목록 — 교사가 있는 곳까지, 그리고 이 차시에 실제로 쓰는 것만.
   *
   * 대기·마침은 뺀다. 되돌아가서 할 일이 없는 화면이고, 대기로 가면 게임이 떠서
   * 수업 중에 그리로 도망갈 구멍이 된다.
   */
  /*
   * 되돌아가기 목록·순서는 **이 차시의 phaseOrder** 를 따른다 (LESSON_PHASES 전역 순서가 아니라).
   * phaseOrder 로 순서를 바꾼 차시(구현 1·2단계, 22차 버그 고치기 등)에서 전역 순서를 쓰면,
   * 뒤 단계가 앞에 오거나(예: 2단계가 앞으로) 현재 단계보다 뒤인 단계까지 되돌아가기에 풀려 버렸다.
   * 차시 순서에서 '현재 단계까지'만 자르고, 목록 순서도 차시 순서를 따른다.
   * phaseOrder 가 없는 차시는 기존대로 LESSON_PHASES 를 쓴다(동작 불변).
   */
  /*
   * 감상(gallery)을 되돌아가기 목록에 단독 단계로 띄우는 차시인가.
   *
   * 보통 감상은 그리기·활동지 버튼 안의 탭이라 목록에서 뺀다. 그런데 그 버튼이 아예 없는
   * 차시(인간과 인공지능 5차시 보충: 동료 검토를 배정만으로 하는 단계)에서는 들어갈 자리가
   * 없어, 교사가 다음 단계로 넘기면 학생이 검토로 돌아올 수 없었다. 아래 조건을 모두 갖춘
   * 차시에서만 단독 단계로 띄운다 - 그 밖의 차시는 지금까지와 같다.
   *  · phaseOrder 에 gallery 를 명시했고, 감상을 열고(galleryEnabled), 배정만 노출(galleryAssignedOnly)
   *  · 그리기(장소)도, 활동지(worksheet) 단계 문항도 없다 = 감상을 품을 버튼이 없다
   */
  const galleryStandalone =
    Boolean(session.phaseOrder?.includes("gallery")) &&
    session.activity?.galleryEnabled !== false &&
    session.activity?.galleryAssignedOnly === true &&
    (session.activity?.places.length ?? 0) === 0 &&
    questionsFor("worksheet").length === 0;
  const phaseSeq: readonly LessonPhase[] = session.phaseOrder?.length
    ? session.phaseOrder
    : LESSON_PHASES;
  const curInSeq = phaseSeq.indexOf(phase);
  const backPhases: LessonPhase[] = (
    curInSeq >= 0
      ? phaseSeq.slice(0, curInSeq + 1)
      : /*
         * 지금 단계가 phaseOrder 에 없을 때(대표적으로 수업을 마친 done)도 차시 순서를 지킨다.
         * 예전에는 전역 순서(LESSON_PHASES)로 물러나서, 38차처럼 감상을 build 앞에 둔 차시가
         * 「② 고치기 → ① 시험 → ③ 마무리」로 뒤섞여 보였다(12/10 리허설).
         */
        phaseSeq.filter((item) => LESSON_PHASES.indexOf(item) <= LESSON_PHASES.indexOf(phase))
  ).filter((item) => {
    if (item === "waiting" || item === "done") return false;
    /*
     * 차시가 단계 순서를 명시하면 그걸 존중한다 — phaseOrder 에 없는 단계는 되돌아가기에도 안
     * 띄운다(교사 대시보드 availablePhase 와 같은 기준). 기분을 대기 화면으로만 돌린 차시(정보 17·
     * 마음 톡톡 6 등)에서 '기분' 되돌아가기 단추가 새는 것을 막는다.
     */
    if (session.phaseOrder?.length && !session.phaseOrder.includes(item)) return false;
    if (item === "mood") return session.moodCheckEnabled;
    if (item === "quiz") return session.quizQuestions.length > 0;
    /*
     * 그리기·활동지·감상은 한 묶음이라 안에서 이미 오갈 수 있다. 목록에는 하나만 둔다.
     * 대표는 보통 "그리기"인데, 그리기가 없는 차시에서는 "활동지"가 그 자리를 맡는다.
     */
    if (item === "gallery") return galleryStandalone;
    // 선택과목 단계 — 그 단계에 쓸 문항이 있을 때만 버튼에 남는다
    if (STEP_PHASES.includes(item)) return questionsFor(item).length > 0;
    if (item === "worksheet") {
      return (
        (session.activity?.places.length ?? 0) === 0 &&
        questionsFor("worksheet").length > 0
      );
    }
    /*
     * 활동이 있어도 그리기가 없는 차시가 있다 (4차시 직업 조사) — 장소로 판단한다.
     *
     * 회고 뒤에 그리기를 두는 차시는 그쪽이 입구다. 여기까지 열어 두면 그리기 단추가
     * 목록 가운데와 끝에 두 번 뜬다.
     */
    const wrapDraw = questionsFor("wrapheal").length > 0;
    if (item === "draw") return !wrapDraw && (session.activity?.places.length ?? 0) > 0;
    if (item === "wrapheal") return wrapDraw;
    if (item === "reflection") return session.reflectionQuestions.length > 0;
    // 마음일기(마음 체크인 리포트) — moodReport 를 켠 차시에서만
    if (item === "mooddiary") return Boolean(session.activity?.moodReport);

    const content =
      item === "progress"
        ? session.progress
        : item === "assessment"
          ? session.assessment
          : session.video;
    return Boolean(
      content &&
        (content.heading?.trim() ||
          content.body?.trim() ||
          content.url?.trim() ||
          content.cards?.length ||
          content.tabs?.length),
    );
  });
  const answered = answers.filter((a) => a.trim()).length;
  const total = session.reflectionQuestions.length;
  // 나의 정보 일기 차시가 성찰 단계를 따로 두지 않으면, 마지막 한마디를 일기 맨 아래에 붙인다 (12/29 교사)
  const diaryWithWords =
    viewPhase === "mooddiary" && Boolean(session.activity?.infoDiary) && total > 0 && !session.phaseOrder?.includes("reflection");

  return (
    <div className="flex min-h-full flex-1 flex-col">
      {/*
        진도 체크 팝업 (도우미 선발 속도 체크). 자립형이라 여기 한 번 얹으면
        자기 상태를 직접 받아 온다 — progressChecks 가 없는 차시에서는 아무것도 안 그린다.
      */}
      <ProgressCheckModal />

      {/*
        앱 게시 링크 제출 모달. 교사가 linkPromptStudentIds 에 넣은 학번으로 로그인한 학생에게만
        접속 직후 한 번 뜬다. 목록이 없거나 학번이 없으면 컴포넌트가 아무것도 렌더하지 않는다
        (다른 수업·학생 영향 0). 제출은 build_url 로 저장(/api/student/artifact 재사용).
      */}
      <LinkPromptModal
        sessionId={data.session.id}
        studentId={data.me.studentId}
        promptIds={data.session.linkPromptStudentIds}
        confirmAll={data.session.appLinkConfirm}
      />

      {/*
        "내 앱 소개 최종 수정" 팝업 (동료 검토 직전). 자립형이라 여기 한 번 얹으면
        자기 상태를 직접 받아 온다 — reviewDescribe 가 없는 차시에서는 GET 이 enabled=false
        라 아무것도 안 그린다.
      */}
      <ReviewDescModal />

      {/*
        돌아온 순간 한 번 띄운다.

        본문 안에 끼워 넣지 않고 화면 위에 띄우는 이유가 둘이다.
         ① 본문에 넣으면 뜰 때 캔버스가 밀리고 사라질 때 다시 올라온다 — 그리는 도중에
            화면이 두 번 움직인다
         ② 활동지·감상에서 아래로 스크롤한 채 돌아오면 위쪽 배너는 화면 밖이라 안 보인다.
            "기록되고 있다"를 체감시키는 것이 이 기능 효과의 대부분인데 그게 사라진다

        pointer-events-none 을 반드시 둔다. 그리는 중에 떠서 획을 가로채면 안 된다.
        문구는 비난조로 쓰지 않는다 — 감시가 아니라 피드백이다.
      */}
      {awayShown !== null && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 top-4 z-40 flex justify-center px-4"
        >
          <p className="animate-[fadeIn_150ms_ease-out] rounded-full border-2 border-ink bg-canvas px-5 py-3 text-center t-body shadow-lg">
            🕐 {formatAway(awayShown)} 동안 자리를 비웠어요
          </p>
        </div>
      )}

      <header className="sticky top-0 z-10 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur">
        <div className="flex w-full items-center justify-between gap-3">
          <div className="min-w-0">
            {/*
              분반으로 여는 수업(선택과목)에서는 반도 차시 번호도 감춘다.
              "1학년 1반" 은 이 수업에 없는 반이고(22명이 5~8반에서 모인다), 차시 번호는
              정보과와 안 겹치게 100번대를 쓰고 있어 학생에게 뜻이 없다.
            */}
            <p className="t-body-sm truncate font-bold">
              {session.groupLabel ? session.title : `${session.lessonNo}차시 · ${session.title}`}
            </p>
            <p className="t-caption mt-0.5">
              {session.groupLabel || `1학년 ${me.classNo}반`} {me.name || "(임시 번호)"} ·{" "}
              {session.phaseLabels?.[phase] ?? PHASE_LABELS[phase]}
            </p>
          </div>
          <Link href="/lesson/history" className="pill pill-secondary t-body-sm shrink-0">
            내 기록
          </Link>
        </div>
      </header>

      {/*
        폭을 묶지 않고 브라우저 너비에 꽉 채운다 — 교사가 교실에서 띄울 때 좌우 여백 없이
        글자가 크게 보이게 하기 위함이다(교사 요청). 과거·현재·미래 모든 수업에 함께 적용된다.
        좌우는 px 로만 숨 쉴 틈을 준다(화면이 넓어질수록 조금 더 벌린다).
      */}
      <main
        className="w-full flex-1 px-4 py-5 sm:px-6 lg:px-8"
        /*
          복사·잘라내기·붙여넣기 막기 (33차 noClipboard). 화면 전체에 한 번 건다 - 안의 모든 입력칸이 받는다.
          안 켠 차시는 빈 객체라 지금과 똑같다.
        */
        {...(session.activity?.noClipboard &&
        (!(session.activity.noClipboardPhases ?? []).length ||
          (session.activity.noClipboardPhases ?? []).includes(viewPhase))
          ? {
              onCopy: (event: { preventDefault: () => void }) => event.preventDefault(),
              onCut: (event: { preventDefault: () => void }) => event.preventDefault(),
              onPaste: (event: { preventDefault: () => void }) => event.preventDefault(),
              onDrop: (event: { preventDefault: () => void }) => event.preventDefault(),
              // 우클릭 메뉴(복사·붙여넣기 메뉴)도 닫는다 - 외부 AI 답을 옮기려면 읽고 직접 쳐야 한다(교사 의도)
              onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
            }
          : {})}
      >
        {/*
          이미 통과한 학생 - 마음 체크인을 마친 뒤 「이미 통과」 카드와 게임 모음 단추. 나머지 화면은 그대로 둔다.
        */}
        {session.prePassed && (!session.moodCheckEnabled || moodSaved) && (
          <section className="mb-5 flex flex-col gap-2 rounded-xl border-2 border-ink bg-lime p-4">
            <p className="t-subhead">이미 통과했어요! 수고했어요. 👏</p>
            <p className="t-body-sm">선생님 검토를 지난 시간에 통과했어요. 남은 시간은 게임 모음에서 자유롭게 보내요.</p>
            <a href="/games" className="pill pill-primary t-body self-start">
              게임 모음으로 가기
            </a>
          </section>
        )}
        {/*
          보충 세션 part 고르기 - 한 코드로 들어와 리포트 ① / 2부를 오간다 (/api/student/switch-part).
          나에게 해당하지 않는 part 는 「해당 없음」 으로 알려 준다.
        */}
        {(session.parts?.length ?? 0) > 1 && (
          <section className="mb-5 flex flex-col gap-2 rounded-xl border-2 border-ink bg-cream p-4">
            <p className="t-subhead">보충할 part 를 골라요</p>
            <div className="flex flex-wrap gap-2">
              {session.parts!.map((p) => (
                <button
                  key={p.sessionId}
                  type="button"
                  disabled={p.current}
                  onClick={async () => {
                    const res = await fetch("/api/student/switch-part", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ sessionId: p.sessionId }),
                    })
                      .then((x) => x.json())
                      .catch(() => null);
                    if (res?.ok) window.location.reload();
                    else alert(res?.message ?? "다시 눌러 주세요.");
                  }}
                  className={`pill t-body-sm ${p.current ? "pill-primary" : "pill-secondary"}`}
                >
                  {p.label}
                  {p.current ? " (지금)" : ""}
                  {p.forMe ? "" : " · 해당 없음"}
                </button>
              ))}
            </div>
            <p className="t-caption">
              {session.parts!.find((p) => p.current)?.forMe === false
                ? "이 part 는 나에게 해당하지 않아요. 다른 part 를 눌러요."
                : "해당하는 part 를 모두 끝내요. 쓴 것은 자동으로 저장돼요."}
            </p>
          </section>
        )}
        {/*
          지난 차시(33차) 선생님 피드백 - 34차 단계 화면 맨 위. 카드를 누르면 그 단계로 간다(되돌아가기가 꺼져 있어도).
        */}
        {stepReview.prior &&
          session.activity?.stepReview &&
          (viewPhase === "reflection" || session.activity.stepReview.steps.some((st) => st.phase === viewPhase)) && (
            <PriorFeedbackBanner
              prior={stepReview.prior}
              viewPhase={viewPhase}
              order={session.activity.stepReview.steps.map((st) => st.phase)}
              phaseLabel={(p) => session.phaseLabels?.[p] ?? PHASE_LABELS[p]}
              onJump={(target) => {
                reviewFreeRef.current = true;
                setFreeNav(true);
                setViewPhase(target);
                window.scrollTo({ top: 0 });
              }}
            />
          )}
        {/*
          되돌아가기 — 교사가 켰을 때만 나온다.

          **지나온 단계만** 나열한다. 아직 안 한 퀴즈를 미리 열어 보거나 남의 작품을
          먼저 들여다보면 수업을 끌고 갈 수가 없다.

          지금 교사가 있는 단계를 늘 오른쪽 끝에 두고, 학생이 뒤로 가 있으면 그 칸이
          "선생님은 여기"로 보인다 — 언제든 한 번에 따라붙을 수 있어야 한다.
        */}
        {freeNav && backPhases.length > 1 && (
          <nav className="mb-5 flex flex-wrap items-center gap-2">
            <span className="t-caption">되돌아가기</span>
            {backPhases.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setViewPhase(item);
                  // 단독 감상 단계(galleryStandalone)로 돌아가면 검토 탭을 바로 편다
                  if (item === "gallery") setWorkTab("gallery");
                }}
                className={`pill t-body-sm ${
                  viewPhase === item ? "pill-primary" : "pill-secondary"
                }`}
              >
                {/* 차시가 단계 이름을 바꿔 쓰는 경우가 있다 (4차시 진도 안내 → AI 관상 체험) */}
                {session.phaseLabels?.[item] ?? PHASE_LABELS[item]}
                {item === phase && viewPhase !== item && " ← 선생님"}
              </button>
            ))}
          </nav>
        )}

        {closed && (
          <p className="mb-5 rounded-md bg-surface px-4 py-3 text-center t-body-sm">
            이 수업은 끝났어요. 내가 쓴 것은 볼 수 있지만 더 저장되지는 않아요.
          </p>
        )}

        {viewPhase === "waiting" &&
          /*
            대기 화면 순서 = 기분 체크 먼저, 그다음 게임(교사 확정 표준).
            들어오자마자 오늘 기분을 남기고, 제출하면 저절로 대기 게임으로 빠진다.
            moodSaved 는 서버에서 오므로 새로고침해도 이미 한 학생은 게임을 바로 본다.
          */
          (session.moodCheckEnabled && !moodSaved ? (
            <MoodPicker
              value={mood}
              reason={moodReason}
              onChange={setMood}
              onReasonChange={setMoodReason}
              onSubmit={submitMood}
              saving={moodSaving}
              saved={moodSaved}
              disabled={closed}
            />
          ) : (session.game.url ?? "").startsWith("answer:") ? (
            /*
              발표 리허설 — 대기 게임 자리에 학생 '본인' 발표 자료를 띄운다.
              game.url 이 "answer:<키>" 면 그 학생의 활동지 답(예: slides_url)을 읽어,
              대기 시간에 자기 슬라이드를 넘겨보며 연습하게 한다(게임 대신).
              ※ 캔바는 frame-ancestors CSP 로 iframe 임베드를 막는다(항상 빈 화면). 그래서
                미리보기를 넣지 않고, 새 탭에서 전체화면으로 넘겨보는 큰 단추만 둔다.
            */
            (() => {
              const relKey = (session.game.url ?? "").slice("answer:".length);
              const raw = (worksheet.answers[relKey] ?? "").trim();
              const slides = raw ? (/^https?:\/\//i.test(raw) ? raw : "https://" + raw) : "";
              if (!slides) {
                // 제출된 링크가 없으면(예: 진로탐색 발표에서 웹 앱 링크 미제출) 링크 대신
                // 선생님께 알리라는 안내를 눈에 띄게 띄운다. 키에 따라 이름을 맞춘다.
                const linkName = relKey === "build_url" ? "웹 앱 링크" : "발표 자료 링크";
                return (
                  <div className="block bg-lime">
                    <h2 className="t-headline">⚠ 내 {linkName}가 없어요</h2>
                    <p className="t-body mt-2 font-semibold">
                      {linkName}가 제출되지 않았어요.
                    </p>
                    <p className="t-body mt-1">
                      발표 순서가 되면 <b>선생님께 손을 들고</b> 말해 주세요.
                    </p>
                  </div>
                );
              }
              return (
                <div className="block bg-lime">
                  <h2 className="t-headline">{session.game.heading || "발표 리허설"}</h2>
                  {session.game.body && (
                    <p className="t-body mt-2 whitespace-pre-wrap">{session.game.body}</p>
                  )}
                  <a
                    href={slides}
                    target="_blank"
                    rel="noreferrer"
                    className="pill pill-primary pill-block mt-4 text-center text-lg"
                  >
                    ▶ 내 발표 자료 열기 (새 탭) — 넘겨보며 리허설
                  </a>
                  <p className="t-caption mt-3 opacity-70">
                    캔바는 여기 화면 안에서 미리보기가 안 돼요. 위 단추를 누르면 새 탭에서 크게 열려요.
                  </p>
                  <p className="t-caption mt-1 break-all opacity-60">{slides}</p>
                </div>
              );
            })()
          ) : (session.game.url ?? "").startsWith("link:") ? (
            /*
              대기 화면에 게임 대신 '파이썬 타자 도우미' 링크 카드 — 설명/취지 + 새 탭 링크 버튼.
              게임은 성찰 보상(rewardGame)으로 옮겼다. game.url 이 "link:<주소>" 면 이 카드가 뜬다.
              새 탭으로 열면 수업 탭은 그대로 남아, 선생님이 시작하면 저절로 넘어간다(focusExempt waiting).
            */
            <section className="flex flex-col gap-4">
              {/* 대기 카드 위에 먼저 할 링크 (1-1 38차 설문조사 등, game.topLinks). 새 탭으로 연다 */}
              {(session.game.topLinks ?? []).map((link) => (
                <div key={link.url} className="block border-2 border-ink bg-coral">
                  <h2 className="t-headline">{link.heading}</h2>
                  {link.body && <p className="t-body mt-2 whitespace-pre-wrap">{link.body}</p>}
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="pill pill-primary pill-block mt-4 text-center text-lg"
                  >
                    ▶ {link.label} (새 탭)
                  </a>
                </div>
              ))}
              <div className="block bg-lime">
                <h2 className="t-headline">{session.game.heading || "기다리는 동안"}</h2>
                {session.game.body && (
                  <p className="t-body mt-2 whitespace-pre-wrap">{session.game.body}</p>
                )}
                <a
                  href={(session.game.url ?? "").slice("link:".length)}
                  target="_blank"
                  rel="noreferrer"
                  className="pill pill-primary pill-block mt-4 text-center text-lg"
                >
                  ▶ {session.game.linkLabel || "파이썬 타자 도우미"} 열기 (새 탭)
                </a>
                <p className="t-caption mt-3">수업이 시작되면 이 화면은 저절로 넘어가요.</p>
              </div>
            </section>
          ) : session.game.url ? (
            /*
              기분 체크를 마쳤거나 안 쓰는 차시 — 먼저 온 학생이 5분을 기다리기도 한다
              (태블릿 부팅, 주소 오타). 그 시간에 게임을 띄운다. 수업이 시작되면 화면이
              저절로 넘어가므로 학생이 게임을 끄고 나올 필요가 없다.
            */
            /*
              대기 게임은 화면(뷰포트)에 **꽉 차되 스크롤이 안 생기게** 둔다. 예전엔 iframe 을
              h-[70vh] 고정으로 뒀는데, 학생 화면은 글자 170%(lesson-2x)라 머리글+70vh 가 뷰포트를
              넘어 페이지가 스크롤됐다(테트리스가 아래로 잘림). 이제 머리글 없이 iframe 하나를
              뷰포트 높이로 묶는다(머리글·바깥 여백만큼 뺌). 게임은 반응형이라 그 안에 맞춰 든다.
            */
            <section className="h-[calc(100dvh-200px)] min-h-[320px] overflow-hidden rounded-lg border border-line">
              <iframe
                src={session.game.url}
                title={session.game.heading || "대기 중 게임"}
                className="h-full w-full"
                allow="fullscreen"
              />
            </section>
          ) : (
            <Placeholder
              title="잠시만 기다려 주세요"
              description="선생님이 시작하면 화면이 저절로 바뀝니다."
            />
          ))}

        {viewPhase === "done" && (
          <Placeholder title="오늘 수업 끝!" description="고생했어요. 태블릿을 정리해 주세요." />
        )}

        {/*
          기분 체크를 안 쓰는 차시인데 교사 화면이 그 단계에 있으면, 학생 화면에 아무것도
          안 그려져 텅 빈다. 대시보드는 이 단계 단추를 안 만들지만, 예전에 눌러 둔 채로
          차시 설정이 바뀌면 그 상태가 남는다 — 실제로 그렇게 남아 있었다.
        */}
        {viewPhase === "mood" && !session.moodCheckEnabled && (
          <Placeholder title="잠시만 기다려 주세요" description="선생님이 다음 화면으로 넘길 거예요." />
        )}

        {viewPhase === "mood" && session.moodCheckEnabled && (
          <>
            <MoodPicker
              value={mood}
              reason={moodReason}
              onChange={setMood}
              onReasonChange={setMoodReason}
              onSubmit={submitMood}
              saving={moodSaving}
              saved={moodSaved}
              disabled={closed}
            />
            {/*
              기분 체크를 마친 학생에게만 이어서 복습을 편다.

              단계를 따로 만들지 않은 이유: 기분 체크가 끝나는 시각은 학생마다 다르고,
              먼저 끝낸 학생은 2~3분을 그냥 앉아 있다. 교사가 버튼을 한 번 더 누르는
              방식이면 그 빈 시간이 그대로 남는다. 여기서는 끝낸 사람부터 알아서 넘어간다.
            */}
            {moodSaved && <ReviewView disabled={closed} />}
          </>
        )}

        {/*
          퀴즈는 이제 여러 단계에 뜰 수 있다(노래 맞히기·감정 추측·AI 감정분석 등).
          서버가 지금 단계(phase)에 맞는 quiz 를 내려주므로, 학생이 그 단계를 보고 있으면
          퀴즈를 띄운다. quiz.globalIndex 로 전체 배열에서 문항을 찾는다(집계와 같은 번호).
        */}
        {quiz && viewPhase === phase && (
          <QuizView
            question={session.quizQuestions[quiz.globalIndex]}
            state={quiz}
            picked={quizAnswers[quiz.globalIndex] ?? -1}
            onPick={pickQuizChoice}
            saving={quizSaving}
            disabled={closed}
          />
        )}

        {viewPhase === "progress" && <ContentView content={session.progress} fallback="진도 안내" />}
        {/*
          선생님이 통과를 준 학생은 여기서 끝난다.

          활동지가 그대로 열려 있으면 다 낸 글을 계속 만지게 되고, 만지다 보면
          고쳐 놓은 것을 무너뜨린다 (done-portal 참조).
        */}
        {showDone && <DonePortal games={doneGames} feedback={passInfo} />}

        {viewPhase === "assessment" && !showDone && (
          <ContentView content={session.assessment} fallback="평가 안내" />
        )}

        {/*
          영상은 교실 앞 전자칠판으로 다 같이 본다. 태블릿에는 영상을 띄우지 않고,
          시청 중에 생각할 질문만 크게 보여준다. 화면을 꽉 채워 다른 데로 눈이 가지 않게 한다.
        */}
        {viewPhase === "video" && (
          <section className="flex flex-col gap-6">
            <div className="block bg-navy text-center text-inverse-ink">
              <p className="t-display">📺 영상 시청 중</p>
              <p className="t-body-lg mt-3">앞 화면을 봐 주세요. 태블릿은 잠시 내려놓아도 됩니다.</p>
              {session.video.body && (
                <p className="t-body-sm mt-5 whitespace-pre-wrap text-left opacity-80">
                  {session.video.body}
                </p>
              )}
            </div>

            {/*
              차시가 따로 정한 "생각할 것" 이 있으면 그것을, 없으면 성찰 질문을 띄운다.

              영상 직후에 성찰을 쓰는 차시(정보과 2차시)는 성찰 질문이 그대로 맞다.
              영상이 수업 맨 앞에 오는 차시에서는 어긋난다 — 시작하자마자
              "지금 내 기분은?" 이 떠서 학생이 지금 답해야 하는 줄 안다.
            */}
            {videoPrompts.length > 0 && (
              <div className="flex flex-col gap-3">
                <h2 className="t-eyebrow text-center">영상을 보면서 생각할 것</h2>
                {videoPrompts.map((question, index) => (
                  <div key={index} className="block bg-lime t-subhead">
                    <span className="mr-2 font-bold">{index + 1}.</span>
                    {question}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/*
          그리기와 활동지는 학생이 스스로 오간다.
          다른 단계와 달리 여기서는 진도가 사람마다 다르다 — 그림을 오래 그리는 학생도
          있고, 글을 쓰다가 "아 그걸 안 그렸네" 하고 돌아가는 학생도 있다. 교사가 한꺼번에
          넘겨 버리면 둘 중 한쪽은 반드시 끊긴다.

          교사가 단계를 바꾸면 화면은 그쪽으로 따라가되(수업 신호), 그 뒤로는 학생이
          자유롭게 오갈 수 있다.
        */}
        {/*
          선택과목 단계 — 문제 정의 · MVP 기획 · 만들기 · AI 검토.
          같은 활동지 화면을 쓰되 그 단계 문항만 보여준다. 교사가 단계를 넘겨야 다음 칸이
          열리므로 시간을 끌고 갈 수 있다 (한 화면에 다 넣으면 첫 칸에서 붙잡힌다).
        */}
        {/*
          STEP 단계 중 일부는 이제 활동지 대신 퀴즈가 뜬다(노래·감정 추측·AI 감정분석).
          그 단계에서는 위의 QuizView 가 그려지므로, 여기 활동지/대기 placeholder 는 건너뛴다.
        */}
        {/*
          라이브 발표 진행 — 이 단계에서는 활동지 대신 발표 화면을 그린다.
          · 추첨 전: 대기 안내 · 추첨 후 시작 전: 발표 순서 목록
          · 발표 중: (내 차례) 발표 안내 / (그 외) 현재 발표자 크게 + 동료평가
          · 모두 끝: 종료 안내
        */}
        {!showDone && inPresentation && (
          presenters.length === 0 ? (
            <Placeholder
              title="발표자 추첨을 기다리는 중"
              description="선생님이 곧 오늘 발표자를 뽑을 거예요."
            />
          ) : presenterIndex < 0 ? (
            <div className="block bg-lime">
              <h2 className="t-headline">오늘 발표 순서</h2>
              <ol className="mt-3 flex flex-col gap-1">
                {presenters.map((p, i) => (
                  <li key={p.studentId} className="t-body">
                    <b>{i + 1}.</b> {p.name} <span className="opacity-60">({p.studentId})</span>
                  </li>
                ))}
              </ol>
              <p className="t-caption mt-3 opacity-70">
                곧 1번부터 발표를 시작해요. 잠깐만 기다려 주세요.
              </p>
            </div>
          ) : currentPresenter ? (
            iAmPresenter ? (
              <div className="block bg-lime text-center">
                <p className="t-caption">
                  내 차례 ({presenterIndex + 1}/{presenters.length})
                </p>
                <h2 className="mt-1 text-2xl font-extrabold">🎤 지금 발표하세요!</h2>
                <p className="t-body mt-2">
                  앞으로 나와 선생님 화면에서 발표해요. 발표 자료는 아래에서 열 수 있어요.
                </p>
                {mySlides && (
                  <a
                    href={mySlides}
                    target="_blank"
                    rel="noreferrer"
                    className="pill pill-primary pill-block mt-3 text-center"
                  >
                    내 발표 자료 열기 (새 탭)
                  </a>
                )}
              </div>
            ) : (
              <section className="flex flex-col gap-4">
                <div className="block bg-lime text-center">
                  <p className="t-caption">
                    지금 발표 중 ({presenterIndex + 1}/{presenters.length})
                  </p>
                  <h2 className="mt-1 text-3xl font-extrabold">{currentPresenter.name}</h2>
                  <p className="t-body opacity-70">{currentPresenter.studentId}</p>
                </div>
                {session.activity && artifact ? (
                  <WorksheetView
                    questions={evalQuestions}
                    place={artifact.place}
                    year={artifact.year}
                    canDraw={false}
                    carried={null}
                    studentName={me.name}
                    studentId={me.studentId}
                    strokes={[]}
                    texts={[]}
                    value={worksheet}
                    onChange={setWorksheet}
                    onSubmit={submitArtifact}
                    onFeedback={handleFeedback}
                    submitted={false}
                    submitError={submitError}
                    disabled={closed}
                    hideSubmit
                    hideSources
                    firstMood={mood}
                    heading="동료평가"
                  />
                ) : (
                  <Placeholder title="불러오는 중" description="잠시만 기다려 주세요." />
                )}
              </section>
            )
          ) : (
            <Placeholder
              title="발표가 모두 끝났어요"
              description="선생님이 다음 화면으로 넘겨 줄 거예요."
            />
          )
        )}

        {/*
          포트폴리오(지난 회기 돌아보기) — 마음 톡톡 8회기 성찰. wrapmap 단계 맨 위에
          학생 '본인'의 지난 활동/작품과 기분 추이를 읽기 전용으로 띄우고, 바로 아래 활동지
          (그때 마음 적기)에 쓰게 한다. 본인 것만 — 친구에게 안 나가고 AI 전송 없음.
        */}
        {!showDone && !inPresentation && session.activity?.portfolio &&
          (session.activity.portfolioSteps ? Boolean(session.activity.portfolioSteps[viewPhase]) : viewPhase === "wrapmap") && (
          <div className="mb-5">
            <PortfolioView
              // 묶음 단계(43차)는 그 묶음만. 단계가 바뀌면 새로 받는다
              key={viewPhase}
              named={session.activity.portfolioNamed === true}
              onlyHeading={session.activity.portfolioSteps?.[viewPhase]}
            />
          </div>
        )}

        {/*
          마음일기 — 마음 톡톡 8회기(마지막). 학기 내내 고른 마음 체크인을 모아 계산·시각화한
          리포트를 읽기 전용으로 띄운다(/api/student/mood-report → MoodReportView). 본인 것만 —
          친구에게 안 나가고, AI 총평은 기분 라벨·숫자만 보고 쓴 것(학번·이름·이유 비전송).
        */}
        {!showDone && !inPresentation && viewPhase === "mooddiary" && session.activity?.moodReport &&
          (session.activity.infoDiary ? <InfoDiaryView /> : <MoodReportView />)}

        {!showDone && !inPresentation && STEP_PHASES.includes(viewPhase) && !(quiz && viewPhase === phase) &&
          (session.activity && artifact && stepQuestions.length > 0 ? (
            <WorksheetView
              questions={stepQuestions}
              place={artifact.place}
              year={artifact.year}
              canDraw={false}
              sourceHints={session.activity.sourceHints ?? undefined}
              carried={carried}
              studentName={me.name}
              studentId={me.studentId}
              // 여기는 intro 를 쓰지 않는다. 한 시간에 활동지 여러 장을 지나는 화면이라
              // 머리글이 지금 어느 단계인지를 말해 줘야 하고, 아래 heading 이 그 일을 한다.
              // 차시 공통 문구를 씌우면 네 단계가 다 같은 제목이 된다.
              strokes={[]}
              texts={[]}
              value={worksheet}
              onChange={setWorksheet}
              onSubmit={submitArtifact}
              onFeedback={handleFeedback}
              submitted={artifact.status === "submitted"}
              submitError={submitError}
              disabled={closed}
              /*
                제출 단추는 마지막 단계에서만 띄운다. 문제 정의를 쓰자마자 "다 했어요" 가
                보이면 거기서 끝내는 학생이 나오고, 아직 그리기가 남은 차시에서는 장소를
                안 고른 채로 누르게 된다 (finalWorkPhase 참조).
              */
              hideSubmit={viewPhase !== finalWorkPhase || session.hideDoneButton === true}
              hideSources={session.activity.sourcesEnabled === false}
              // 기분 다시 고르기 문항이 오늘 처음 고른 낱말을 나란히 띄운다
              firstMood={mood}
              heading={session.phaseLabels?.[viewPhase] ?? PHASE_LABELS[viewPhase]}
            />
          ) : session.activity?.portfolioSteps?.[viewPhase] ? null : (
            // 돌아보기 묶음 단계는 위의 내 기록만 보여 준다 (쓰는 칸 없음)
            <Placeholder title="준비하고 있어요" description="잠시만 기다려 주세요." />
          ))}

        {/*
          탭이 하나뿐이면 탭 줄을 만들지 않는다.

          그리기도 감상도 없는 차시에서는 「활동지 쓰기」 단추 하나가 남는데, 그건
          누를 곳이 아니라 지금 보고 있는 화면의 이름이다. 누르면 아무 일도 안 나는
          단추가 화면 맨 위에 있으면 학생은 그것부터 눌러 본다.
        */}
        {isWorkPhase && !showDone && !inGraphDraw && !brainMerged && !pureGallery && session.activity && Number(canDraw) + Number(canShare) > 0 && (
          <div className="mb-5 flex gap-2">
            {/*
              그리기가 없는 차시도 있다 (4차시 직업 조사처럼 글만 쓰는 활동).
              장소 목록이 비어 있으면 그리기 탭 자체를 만들지 않는다 — 눌러 봐야
              고를 장소가 없는 빈 화면이 나온다.

              차례는 차시가 정한다. 기본은 "그리고 나서 설명한다" 지만, 먼저 정하고
              그것을 그리는 활동에서는 활동지가 왼쪽에 서야 한다 (worksheetFirst).
              탭 차례가 곧 순서 안내라, 뒤집혀 있으면 말로 아무리 일러도 학생은
              왼쪽부터 누른다.
            */}
            {canDraw && !worksheetFirst && (
              <button
                type="button"
                onClick={() => setWorkTab("draw")}
                className={`pill flex-1 ${activeTab === "draw" ? "pill-primary" : "pill-secondary"}`}
              >
                {session.activity?.brainImage ? "뇌구조 이미지" : "그림 그리기"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setWorkTab("worksheet")}
              disabled={session.activity.worksheet.length === 0}
              className={`pill flex-1 ${
                activeTab === "worksheet" ? "pill-primary" : "pill-secondary"
              }`}
            >
              {session.activity.worksheetTabLabel || "활동지 쓰기"}
            </button>
            {canDraw && worksheetFirst && (
              <button
                type="button"
                onClick={() => setWorkTab("draw")}
                className={`pill flex-1 ${activeTab === "draw" ? "pill-primary" : "pill-secondary"}`}
              >
                {session.activity?.brainImage ? "뇌구조 이미지" : "그림 그리기"}
              </button>
            )}
            {/*
              먼저 끝낸 학생이 갈 곳. 그림은 그리는 순간 갤러리에 올라가므로
              (gallery.ts 의 isVisible) 아직 그리는 중인 반에서도 볼 것이 있다.

              감정을 쓰는 차시에서는 이 탭 자체를 만들지 않는다 — 마음 이야기는
              친구에게 보이면 안 된다 (galleryEnabled 참조).
            */}
            {canShare && (
              <button
                type="button"
                onClick={() => setWorkTab("gallery")}
                className={`pill flex-1 ${activeTab === "gallery" ? "pill-primary" : "pill-secondary"}`}
              >
                {healingShare ? "그림 감상" : session.activity?.galleryTabLabel || `${workNoun} 감상`}
              </button>
            )}
          </div>
        )}

        {/*
          두 번째 그림판(인생 그래프) — wrapheal 단계 전용. 백지에서 손으로 그래프를
          그린다. 장소 선택 없이(places 비움) 바로 캔버스가 뜨고, graph 슬롯에 저장된다.
        */}
        {/*
          뇌구조(8회기) — 탭 없이 한 화면: 위에 활동지(내용·감정·색·마음 크기),
          바로 아래에 뇌구조 이미지 패널. 둘을 오가는 탭을 없애 하나의 흐름으로 만든다(교사 요청).
        */}
        {brainMerged && session.activity && artifact && (
          <div className="flex flex-col gap-6">
            <WorksheetView
              questions={plainWorksheetQuestions}
              place={artifact.place}
              year={artifact.year}
              canDraw={canDraw}
              sourceHints={session.activity.sourceHints ?? undefined}
              carried={carried}
              studentName={me.name}
              studentId={me.studentId}
              intro={session.activity.worksheetIntro}
              strokes={artifact.strokes}
              texts={artifact.texts}
              value={worksheet}
              onChange={setWorksheet}
              onSubmit={submitArtifact}
              onFeedback={handleFeedback}
              submitted={artifact.status === "submitted"}
              submitError={submitError}
              disabled={closed}
              hideSubmit={viewPhase !== finalWorkPhase || session.hideDoneButton === true}
              hideSources={session.activity.sourcesEnabled === false}
              heading={session.phaseLabels?.[viewPhase] ?? PHASE_LABELS[viewPhase]}
            />
            <BrainImagePanel
              key={`${session.activity.activityId}::brain`}
              answers={worksheet.answers}
              initial={artifact.brainImage}
              prompt={session.activity.drawPrompt}
              disabled={closed}
              onGenerated={(dataUrl) =>
                setArtifact((prev) =>
                  prev ? { ...prev, brainImage: { dataUrl, at: Date.now() } } : prev,
                )
              }
            />
          </div>
        )}

        {inGraphDraw &&
          (session.activity?.secondDraw && graphArtifact ? (
            <DrawBoard
              key={`${session.activity.activityId}::graph`}
              initialStrokes={graphArtifact.strokes}
              initialTexts={graphArtifact.texts}
              initialRev={graphArtifact.saveRev}
              places={[]}
              showPrompt={session.activity.drawSkipPlace}
              place=""
              year={session.activity.year}
              drawPrompt={{
                heading: session.activity.secondDraw.heading,
                body: session.activity.secondDraw.body,
              }}
              title={session.activity.secondDraw.title}
              background={session.activity.secondDraw.background}
              saveSlot="graph"
              onPlaceChange={() => undefined}
              onExit={(strokes, texts, saveRev) =>
                setGraphArtifact((prev) => (prev ? { ...prev, strokes, texts, saveRev } : prev))
              }
              disabled={closed}
            />
          ) : (
            <Placeholder title="그림판을 준비하고 있어요" description="잠시만 기다려 주세요." />
          ))}

        {isWorkPhase &&
          !showDone &&
          !inGraphDraw &&
          !brainMerged &&
          activeTab === "draw" &&
          /*
            뇌구조(8회기)는 손그림 대신 AI 이미지 생성이다. 활동지(상황·감정·색·마음 크기)를
            채우면 패널의 버튼이 켜지고, 서버가 그 학생 artifact 의 답을 읽어 그림을 그려 준다.
            이 분기 없는 다른 그리기 차시는 지금까지처럼 DrawBoard 로 손그림을 그린다.
          */
          (session.activity?.brainImage ? (
            session.activity && artifact ? (
              <BrainImagePanel
                key={`${session.activity.activityId}::brain`}
                answers={worksheet.answers}
                initial={artifact.brainImage}
                prompt={session.activity.drawPrompt}
                disabled={closed}
                onGenerated={(dataUrl) =>
                  setArtifact((prev) =>
                    prev ? { ...prev, brainImage: { dataUrl, at: Date.now() } } : prev,
                  )
                }
              />
            ) : (
              <Placeholder title="준비하고 있어요" description="잠시만 기다려 주세요." />
            )
          ) : session.activity && artifact ? (
            <DrawBoard
              key={session.activity.activityId}
              initialStrokes={artifact.strokes}
              initialTexts={artifact.texts}
              initialRev={artifact.saveRev}
              places={session.activity.drawSkipPlace ? [] : session.activity.places}
              showPrompt={session.activity.drawSkipPlace}
              place={artifact.place}
              year={artifact.year}
              techExamples={session.activity.techExamples}
              drawPrompt={session.activity.drawPrompt}
              background={session.activity.drawBackground ?? undefined}
              title={artifactTitle(
                session.activity.artifactTitle,
                artifact.year,
                artifact.place,
              )}
              onPlaceChange={choosePlace}
              onExit={(strokes, texts, saveRev) =>
                setArtifact((prev) => (prev ? { ...prev, strokes, texts, saveRev } : prev))
              }
              disabled={closed}
            />
          ) : (
            <Placeholder title="그림을 준비하고 있어요" description="잠시만 기다려 주세요." />
          ))}

        {isWorkPhase &&
          !showDone &&
          !inGraphDraw &&
          !brainMerged &&
          activeTab === "worksheet" &&
          (session.activity && artifact ? (
            <WorksheetView
              questions={plainWorksheetQuestions}
              place={artifact.place}
              year={artifact.year}
              canDraw={canDraw}
              sourceHints={session.activity.sourceHints ?? undefined}
              carried={carried}
              studentName={me.name}
              studentId={me.studentId}
              intro={session.activity.worksheetIntro}
              strokes={artifact.strokes}
              texts={artifact.texts}
              value={worksheet}
              onChange={setWorksheet}
              onSubmit={submitArtifact}
              onFeedback={handleFeedback}
              submitted={artifact.status === "submitted"}
              submitError={submitError}
              disabled={closed}
              /*
                활동지 뒤에 아직 단계가 남은 차시에서는 제출 단추를 숨긴다.

                마음 톡톡은 활동지(감정 낱말·경험 글) 다음에 AI 감정 렌즈가 온다.
                여기에 "다 했어요" 가 보이면 글만 쓰고 제출해 버리는 학생이 나오고,
                그러면 오늘 활동의 절반을 건너뛴 채로 끝난다.

                활동지 문항만 있는 차시(정보과)에서는 여기가 마지막이라 그대로 띄운다.
                회고 뒤에 그리기가 오는 차시(마음 톡톡 3회기)에서는 그 그리기 화면이
                마지막이므로 거기서 뜬다 — 같은 규칙 하나로 판단한다.
              */
              hideSubmit={viewPhase !== finalWorkPhase || session.hideDoneButton === true}
              hideSources={session.activity.sourcesEnabled === false}
              /*
                제목은 지금 단계(viewPhase)의 이름을 따른다.

                이 활동지 칸은 worksheet 뿐 아니라 wrapheal(공감 문장·감정 대화) 같은
                단계도 함께 쓴다. worksheet 라벨을 박아 두면 wrapheal 화면에도 "이미지 AI
                체험" 처럼 엉뚱한 제목이 뜬다 — 그래서 지금 단계의 라벨을 쓴다.
                (「인간과 인공지능」 3차시가 worksheet 에 얹는 "2차 살펴보기" 도 그대로 나온다.)
              */
              heading={session.phaseLabels?.[viewPhase] ?? PHASE_LABELS[viewPhase]}
            />
          ) : (
            <Placeholder title="활동지를 준비하고 있어요" description="잠시만 기다려 주세요." />
          ))}

        {isWorkPhase && !showDone && !inGraphDraw && activeTab === "gallery" && (
          <GalleryView disabled={closed} noun={healingShare ? "힐링 스페이스" : workNoun} />
        )}

        {/*
          보상 게임 — 성찰을 제출하고 구현 1·2·3단계 제출까지 다 마친 학생에게만 열린다.
          대기 자리에 있던 게임이 여기로 옮겨 와, 활동을 끝낸 상으로 쉬는 시간을 준다 (요청: 17차).
        */}
        {/*
          단계별 교사 검토(33차) - 성찰 아래가 아니라 위에 둔다. 선생님 답이 오면 게임 화면으로 바뀌어도
          단계별 피드백 카드(누르면 그 단계로 이동)가 계속 보여야 고치러 갈 수 있다.
        */}
        {viewPhase === "reflection" && session.activity?.stepReview && (
          <StepReviewPanel
            state={stepReview}
            config={session.activity.stepReview}
            answers={worksheet.answers}
            phaseLabel={(p) => session.phaseLabels?.[p] ?? PHASE_LABELS[p]}
            onJump={(target) => {
              reviewFreeRef.current = true;
              setFreeNav(true);
              setViewPhase(target);
            }}
            onUnlock={() => setRewardUnlocked(true)}
          />
        )}

        {viewPhase === "reflection" &&
          rewardUnlocked &&
          session.rewardGame &&
          (session.rewardGame.games && session.rewardGame.games.length > 0 ? (
            /*
              여러 게임 '고르기' 창 (22차 — 그동안 정보 시간에 한 게임 모두 고르기). 게임이 여러 개라
              iframe 하나로 못 담으니 카드 그리드로, 각 게임은 새 탭으로 연다 (done-portal 카드 스타일 재사용).
            */
            <section className="flex flex-col gap-5">
              <div className="block flex flex-col gap-2 bg-lime">
                <p className="t-display">{session.rewardGame.heading || "수고했어요! 🎮"}</p>
                {session.rewardGame.body && (
                  <p className="t-body-lg whitespace-pre-line">{session.rewardGame.body}</p>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <h2 className="t-headline">게임 고르기</h2>
                <p className="t-note">새 창으로 열려요. 선생님이 부르면 돌아오세요.</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {session.rewardGame.games.map((game) => (
                    <a
                      key={game.url}
                      href={game.url}
                      target="_blank"
                      rel="noreferrer"
                      className="card flex flex-col gap-1 text-center transition active:scale-[0.99]"
                    >
                      <span className="t-card-title">{game.label}</span>
                      {game.hint && <span className="t-body-sm text-muted">{game.hint}</span>}
                    </a>
                  ))}
                </div>
              </div>
            </section>
          ) : session.rewardGame.url ? (
            /* 단일 보상 게임 — 머리글·설명 없이 iframe 하나만 (상자에 맞춰 %로 줄여 세로 스크롤 없앰) */
            <RewardGameFrame
              url={session.rewardGame.url}
              title={session.rewardGame.heading || "보상 게임"}
            />
          ) : null)}

        {(viewPhase === "reflection" || diaryWithWords) && !(rewardUnlocked && session.rewardGame) && (
          <section className={`flex flex-col gap-6 ${diaryWithWords ? "mt-8" : ""}`}>
            {/* 선생님이 보내는 편지 (정보 12/28 마지막 한마디). 문구는 데이터(activity.teacherLetter) */}
            {session.activity?.teacherLetter ? (
              <>
                <div
                  className="relative overflow-hidden rounded-3xl px-5 py-5"
                  style={{ background: "linear-gradient(165deg,#fdeef4,#efe9fd 60%,#e6f3fb)" }}
                >
                  <span aria-hidden="true" className="absolute right-4 top-3 text-sm opacity-60">✦ ☁</span>
                  <p className="text-sm font-semibold text-ink/70">선생님이 보내는 편지</p>
                  <p className="mt-2 whitespace-pre-line text-[16px] leading-relaxed">{session.activity.teacherLetter}</p>
                </div>
                <div>
                  <h2 className="t-headline">{session.phaseLabels?.reflection ?? "마지막 한마디"}</h2>
                  <p className="t-body mt-1">쓰고 싶은 칸만 적어도 괜찮아요.</p>
                </div>
              </>
            ) : (
            <div>
              <h2 className="t-display">오늘의 성찰</h2>
              <p className="t-body mt-2">
                {total}개 질문에 모두 답해 주세요. ({answered}/{total} 작성)
              </p>
            </div>
            )}

            {/*
              차시가 정한 그림이 있으면 문항 위에 읽기 전용으로 붙인다 (9차시 실천 수칙).
              방안을 백지에서 떠올리는 대신, 이 그림에서 골라 자기 말로 쓰게 한다.
            */}
            {session.reflectionImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={session.reflectionImage}
                alt="개인정보 보호 실천 수칙"
                className="w-full max-w-lg self-center rounded-lg border border-line"
              />
            )}

            {session.reflectionQuestions.map((question, index) => (
              <div key={index} className="flex flex-col gap-3">
                {/* 질문에 예시를 줄 바꿔 붙이는 경우가 있다. 안 그러면 한 줄로 뭉친다 */}
                <label
                  htmlFor={`answer-${index}`}
                  className="block bg-cream t-subhead whitespace-pre-wrap"
                >
                  <span className="mr-2 font-bold">{index + 1}.</span>
                  {question}
                </label>
                <textarea
                  id={`answer-${index}`}
                  value={answers[index] ?? ""}
                  onChange={(event) =>
                    setAnswers((prev) =>
                      prev.map((value, i) => (i === index ? event.target.value : value)),
                    )
                  }
                  rows={3}
                  maxLength={1000}
                  disabled={closed}
                  placeholder="여기에 적어 주세요"
                  className="field disabled:opacity-60"
                />
              </div>
            ))}

            {/*
              규칙 만들기 차시(rules_result 문항 있음)는 성찰에 오늘 완성한 규칙 표를 함께 띄운다
              — "가장 마음에 드는 규칙 하나" 를 고르는 질문을 표를 보며 쓰게 한다(교사 요청, 마음 톡톡 7회기).
            */}
            {(session.activity?.worksheet ?? []).some((q) => q.kind === "rules_result") && (
              <div className="flex flex-col gap-2">
                <h3 className="t-subhead">오늘 완성한 우리 학교 규칙</h3>
                <RulesResultPanel />
              </div>
            )}

            <span className="t-caption" aria-live="polite">
              {reflectionState === "saving" && "저장 중…"}
              {reflectionState === "saved" && "자동 저장됨"}
              {reflectionState === "done" && "제출 완료"}
              {reflectionState === "idle" && "쓰는 동안 자동으로 저장돼요"}
            </span>

            {/* 단계별 교사 검토 차시(33차)는 「선생님께 검토 받기」 하나로 성찰 제출 + 검토 요청 */}
            {session.activity?.stepReview ? (
              <StepReviewSubmit
                state={stepReview}
                config={session.activity.stepReview}
                answers={worksheet.answers}
                canSubmit={answered > 0}
                disabled={closed || reflectionState === "saving"}
                submitReflection={() => saveReflection(answers, true)}
              />
            ) : (
            <button
              type="button"
              onClick={() => void handleReflectionSubmit()}
              disabled={
                /*
                  보통은 한 개라도 써야 제출이 열린다. 다만 보상 게임이 requireReflection:false 면
                  '오늘은 검사하지 않습니다' — 성찰을 비워도 버튼을 눌러 바로 게임을 연다 (22차).
                */
                (session.rewardGame?.requireReflection === false ? false : answered === 0) ||
                reflectionState === "saving" ||
                closed
              }
              className="pill pill-primary pill-block"
            >
              {session.rewardGame && !session.activity?.stepReview
                ? "제출하고 게임하기"
                : reflectionState === "done"
                  ? "다시 제출하기"
                  : "제출하기"}
            </button>
            )}

            {answered < total && answered > 0 && (
              <p className="t-body-sm text-center">
                아직 답하지 않은 질문이 {total - answered}개 있어요.
              </p>
            )}

            {session.reflectionPublic && (
              <section className="mt-2 flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="t-eyebrow">친구들의 성찰</h3>
                  {/*
                    친구 글은 공개를 켜는 순간 한 번 받아 온다. 그 뒤에 낸 친구 글은
                    이 버튼을 눌러야 들어온다 — 4초마다 다 읽으면 읽기가 감당이 안 된다.
                  */}
                  <button
                    type="button"
                    onClick={() => void refreshPeers()}
                    className="pill pill-secondary t-body-sm"
                  >
                    새로 온 글 보기
                  </button>
                </div>

                {data.peers.length === 0 && (
                  <p className="t-body">
                    아직 낸 친구가 없어요. 잠시 뒤 <b>새로 온 글 보기</b>를 눌러 보세요.
                  </p>
                )}

                <ul className="flex flex-col gap-3">
                  {data.peers.map((peer, index) => (
                    <li key={index} className="card">
                      <span className="t-body-sm font-bold">{peer.name}</span>
                      {peer.answers.map(
                        (answer, i) =>
                          answer.trim() && (
                            <p key={i} className="t-body mt-2 whitespace-pre-wrap">
                              <span className="font-bold">{i + 1}. </span>
                              {answer}
                            </p>
                          ),
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </section>
        )}
      </main>

      {/*
        보상 게임 잠금 안내 — 성찰을 냈지만 구현 제출이 빠진 학생에게 뜬다. 어느 단계가 빠졌는지
        알려 주고, 누르면 그 단계로 바로 데려간다(freeNav). 채워 돌아와 다시 제출하면 게임이 열린다.
      */}
      {rewardMissing && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
        >
          <div className="flex w-full max-w-md flex-col gap-4 rounded-xl border-2 border-ink bg-canvas p-6">
            <h2 className="t-headline">🎮 게임은 조금만 더!</h2>
            <p className="t-body">
              {rewardMissing.every((item) => item.submitted) ? (
                <>
                  아래 단계에서 아직 <b>제출</b>하지 않았어요. 거기서 제출하면 게임이 열려요.
                </>
              ) : (
                <>
                  아래 단계의 <b>AI 채점</b>을 아직 통과하지 못했어요. 코드를 고쳐 AI 채점을 통과하면 게임이 열려요.
                </>
              )}
            </p>
            <ul className="flex flex-col gap-2">
              {rewardMissing.map((item) => (
                <li key={item.phase}>
                  <button
                    type="button"
                    onClick={() => {
                      setViewPhase(item.phase);
                      setRewardMissing(null);
                    }}
                    className="pill pill-primary pill-block text-center"
                  >
                    {item.label} 로 가기 →
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setRewardMissing(null)}
              className="pill pill-secondary pill-block"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      {/*
        수업 화면에도 방침 링크를 둔다. 다만 그리기 화면에서는 감춘다 —
        캔버스가 남은 세로를 재서 크기를 정하는데, 아래에 줄이 하나 붙으면 그만큼
        그리는 면이 줄어든다. 수업 중에 약관을 읽을 일은 없고, 진입 화면에 늘 있다.
      */}
      {!isWorkPhase && <SiteFooter />}

      {/* 게임으로만 끝나지 않게 — 수업이 시작되는 순간 원리를 한 번 짚어 준다 */}
      {showExplainer && (
        <ExplainerModal
          content={session.gameExplainer}
          onClose={() => setShowExplainer(false)}
        />
      )}
    </div>
  );
}

function ExplainerModal({ content, onClose }: { content: Content; onClose: () => void }) {
  const hasAnything =
    content.heading || content.body || content.cards?.length || content.tabs?.length;
  if (!hasAnything) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="explainer-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-lg bg-canvas p-6 sm:rounded-lg">
        <p className="t-eyebrow">방금 한 게임의 원리</p>
        <h2 id="explainer-title" className="t-display mt-2">
          {content.heading}
        </h2>

        {content.body && <p className="t-body-lg mt-4 whitespace-pre-wrap">{content.body}</p>}

        {content.cards && content.cards.length > 0 && (
          <div className="mt-5 flex flex-col gap-3">
            {content.cards.map((card, index) => (
              <article
                key={index}
                className={`block ${["bg-lime", "bg-mint", "bg-cream", "bg-lilac"][index % 4]}`}
              >
                <header className="flex flex-wrap items-baseline gap-x-3">
                  {card.badge && (
                    <span className="rounded-full bg-ink px-3 py-1 text-sm font-semibold text-canvas">
                      {card.badge}
                    </span>
                  )}
                  <h3 className="t-card-title">{card.title}</h3>
                </header>
                {card.lines.length > 0 && (
                  <ul className="mt-3 flex flex-col gap-2">
                    {card.lines.map((line, i) => (
                      <li key={i} className="t-body-lg">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        )}

        <button type="button" onClick={onClose} className="pill pill-primary pill-block mt-6">
          알겠어요, 수업 시작!
        </button>
      </div>
    </div>
  );
}

/** "42초" · "1분 20초" — 중1이 바로 읽을 수 있게 */
function formatAway(ms: number): string {
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total}초`;
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return sec === 0 ? `${min}분` : `${min}분 ${sec}초`;
}

function Placeholder({ title, description }: { title: string; description: string }) {
  return (
    <section className="block flex flex-col items-center justify-center gap-3 bg-lilac py-20 text-center">
      <h2 className="t-display">{title}</h2>
      <p className="t-body-lg">{description}</p>
    </section>
  );
}

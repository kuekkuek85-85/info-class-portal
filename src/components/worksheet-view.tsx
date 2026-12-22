"use client";

import { useEffect, useRef, useState } from "react";

import { AiReviewPanel } from "@/components/ai-review-panel";
import { AiFeedbackPanel } from "@/components/ai-feedback-panel";
import { ComfortBotPanel } from "@/components/comfort-bot-panel";
import { DilemmaGame } from "@/components/dilemma-game";
import { EmotionLensPanel } from "@/components/emotion-lens-panel";
import { RelayPanel } from "@/components/relay-panel";
import { RulesResultPanel } from "@/components/rules-result-panel";
import { StreamsSolo } from "@/components/streams-solo";
import { LedAnimator } from "@/components/led-animator";
import { DiceBuilder } from "@/components/dice-builder";
import { RpsSim, RpsFill, RpsJudge } from "@/components/rps-builders";
import { CodeFill } from "@/components/code-fill";
import { CodeChoose } from "@/components/code-choose";
import { StreamsBroadcast } from "@/components/streams-broadcast";
import { ClassPoll } from "@/components/class-poll";
import { VibeCodePanel } from "@/components/vibe-code-panel";
import { HtmlPlayField } from "@/components/html-play-field";
import { GameBoard } from "@/components/game-board";
import { ContestRoundPanel } from "@/components/contest-round-panel";
import { ExploreVotePanel } from "@/components/explore-vote-panel";
import { GameVotePanel } from "@/components/game-vote-panel";
import { CandidateGallery, useCandidateRole } from "@/components/candidate-role";
import { MyFeedbackList } from "@/components/my-feedback-list";
import { buildPromptFrom } from "@/lib/html-sandbox";
import { EmotionQuiz } from "@/components/emotion-quiz";
import { ImageField } from "@/components/image-field";
import { ListField } from "@/components/list-field";
import { RowsField } from "@/components/rows-field";
import { ClozeField } from "@/components/cloze-field";
import { MoodRecheck } from "@/components/mood-recheck";
import { ReceivedFeedbackPanel } from "@/components/received-feedback-panel";
import { DiagnosticQuiz } from "@/components/diagnostic-quiz";
import { AndQuiz } from "@/components/and-quiz";
import { MaskingField } from "@/components/masking-field";
import { ScamSim } from "@/components/scam-sim";
import { TypingGame } from "@/components/typing-game";
import { SubmitPanel, useJumpToField } from "@/components/submit-panel";
import { TeacherNotePanel } from "@/components/teacher-note-panel";
import { ArtifactCanvas } from "@/components/artifact-canvas";
import { TechExampleChips } from "@/components/tech-examples";
import {
  DEFAULT_SOURCE_HINTS,
  TRAITS,
  type Stroke,
  type TextItem,
  type WorksheetQuestion,
} from "@/lib/types";
import { normalizeUrl, URL_ANSWER_KEYS } from "@/lib/url";
import { computeScaleResult } from "@/lib/scale-score";

/**
 * 활동지 — 그린 것을 말로 옮기는 단계.
 *
 * 그림만 그리고 끝나면 "그림 잘 그리는 학생"의 활동이 된다. 무엇을 왜 그렸는지 적게 해야
 * 기술 이야기가 되고, 그게 이 수업의 목적이다.
 *
 * 성찰과 같은 1.5초 자동 임시저장을 쓴다. 30분 수업의 뒷부분이라 종이 울릴 때 쓰던 것이
 * 날아가면 다시 받을 방법이 없다 (PRD 3.4).
 */

const AUTOSAVE_MS = 1500;

/**
 * 붙여넣기 막기 — text·long 입력에 켜는 핸들러 묶음 (11차시 복붙 방지, noPaste).
 *
 * onPaste 하나만으로도 Ctrl/⌘+V·우클릭 붙여넣기·메뉴 붙여넣기가 다 막히지만,
 * 우클릭 메뉴 자체와 드래그-드롭·키 조합까지 함께 닫아 **직접 타이핑을 유도**한다.
 * 노트북(데스크톱) 전제이고 완벽 차단은 아니다 — 목적은 AI 답을 통째로 옮겨 붙이는
 * 것을 번거롭게 해 자기 말로 다시 쓰게 하는 것이다.
 *
 * 끄면(대부분의 차시) 빈 객체라 기존 입력칸은 그대로 붙여넣기가 된다.
 */
/**
 * list 문항 답(문자열 배열 JSON)을 사람이 읽는 한 줄로 바꾼다 (echo 표시용).
 *
 * "[" 로 시작하고 문자열 배열로 파싱되면 빈 항목을 빼고 " · " 로 잇는다. 아니면 원문
 * 그대로 — 대괄호로 시작하지 않는 보통 답은 손대지 않는다.
 */
function listDisplay(raw: string): string {
  if (!raw.startsWith("[")) return raw;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return raw;
    /*
     * rows 문항 답(객체 배열 JSON, 예: 33차 입력·처리·출력 표)도 사람이 읽게 - 한 줄은 칸 값을 " → " 로,
     * 줄끼리는 " / " 로 잇는다. 34차가 33차 표를 echo 할 때 JSON 이 날것으로 뜨지 않게(2026-11-19).
     */
    if (parsed.some((v) => v && typeof v === "object" && !Array.isArray(v))) {
      const lines = parsed
        .filter((v): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v))
        .map((row) =>
          Object.values(row)
            .map((cell) => String(cell ?? "").trim())
            .filter(Boolean)
            .join(" → "),
        )
        .filter(Boolean);
      return lines.length > 0 ? lines.join(" / ") : "";
    }
    const items = parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
    return items.length > 0 ? items.map((v) => v.trim()).join(" · ") : raw;
  } catch {
    return raw;
  }
}

function pasteBlockProps(block: boolean) {
  if (!block) return {};
  const stop = (event: { preventDefault: () => void }) => event.preventDefault();
  return {
    onPaste: stop,
    onDrop: stop,
    onContextMenu: stop,
    onKeyDown: (event: {
      ctrlKey: boolean;
      metaKey: boolean;
      key: string;
      preventDefault: () => void;
    }) => {
      // 붙여넣기 키만 막는다. Ctrl+C·Ctrl+A·화살표 등 나머지는 그대로 둔다
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v") {
        event.preventDefault();
      }
    },
  };
}

/**
 * 마지막으로 자동으로 채워 넣은 글을 적어 두는 자리.
 *
 * 학생이 그 뒤에 손을 댔는지 가리는 데 쓴다 — 지금 칸에 있는 글이 이것과 같으면
 * 손대지 않은 것이다. 문항으로 만들지 않았으므로 화면에는 안 나오고, CSV 내보내기는
 * 성찰만 내보내므로 밖으로도 안 나간다.
 */
function autoKeyOf(key: string): string {
  return `__auto_${key}`;
}

/**
 * `{키}` 를 그 칸의 답으로 바꾼다. 안 쓴 칸이 들어간 줄은 통째로 뺀다.
 *
 * 줄 단위로 빼는 이유: "꼭 필요한 기능은 {mvp_must1} 이야." 에서 기능을 안 썼을 때
 * "꼭 필요한 기능은  이야." 가 남으면, 학생이 그걸 그대로 캔바에 넣는다.
 */
function renderPrefill(template: string, answers: Record<string, string>): string {
  return template
    .split("\n")
    .map((line) => {
      let missing = false;
      const filled = line.replace(/\{(\w+)\}/g, (_, key: string) => {
        const answer = (answers[key] ?? "").trim();
        if (!answer) missing = true;
        return answer;
      });
      return missing ? "" : filled;
    })
    .filter(Boolean)
    .join("\n")
    .trim();
}

export interface WorksheetValue {
  answers: Record<string, string>;
  traits: string[];
  sources: { site: string; ai: string };
}

interface WorksheetViewProps {
  questions: WorksheetQuestion[];
  place: string;
  year: number;
  /**
   * 그리는 차시인가.
   *
   * 아니면 머리글이 통째로 거짓말이 된다 — 4차시(직업 조사)에서 "내 그림 설명하기 /
   * 2040년의 내가 고른 장소 — 무엇을 그렸는지 적어 주세요" 가 떠 있었다.
   * 그린 것도 고른 장소도 없는 화면이다.
   */
  canDraw: boolean;
  /** 출처 두 칸의 예시. 차시가 안 정하면 그림 활동 기준 기본값을 쓴다 */
  sourceHints?: { site: string; ai: string };
  /** 지난 차시에 쓴 답. 활동지 맨 위에 읽기 전용으로 붙는다 */
  carried?: { heading: string; rows: { label: string; value: string }[] } | null;
  /**
   * 제출 단추를 감춘다.
   *
   * 선택과목은 한 시간에 네 단계를 지나는데, 단계마다 "다 했어요" 가 뜨면 문제 정의만
   * 쓰고 끝내는 학생이 나온다. 마지막 단계에서만 띄운다.
   */
  hideSubmit?: boolean;
  /**
   * 출처 두 칸을 아예 안 띄운다.
   *
   * 이 칸은 수행평가1이 "출처 밝히기 태도" 를 평가해서 고정으로 붙여 둔 것이다
   * (PRD 7). 그 평가가 없는 차시에서는 매 화면 끝에 안 쓰는 상자가 하나 더 있는 셈이라
   * 오히려 방해가 된다 — 「인간과 인공지능」 3차시가 그렇다.
   */
  hideSources?: boolean;
  /**
   * 이 학생 이름. 문항 글의 {이름} 자리에 들어간다 (named 참조).
   *
   * 답으로 저장되지도, 어디로 보내지도 않는다 — 자기 화면에 자기 이름을 띄우는 것뿐이다.
   */
  studentName?: string;
  /**
   * 이 학생 학번. 문항 글의 {학교계정} 자리에 학교 계정 주소로 만들어 들어간다 (named 참조).
   *
   * 답으로 저장되지도, 어디로 보내지도 않는다 — studentName 과 같다.
   */
  studentId?: string;
  /**
   * 차시가 정한 활동지 첫 화면 문구. heading 과 기본값 둘 다를 이긴다 (ActivityContent
   * 의 worksheetIntro). 그림을 재료 삼아 다른 글을 쓰는 활동지에서 기본 문구가
   * "무엇을 그렸는지 적어 주세요" 라고 거짓말하는 것을 막는다.
   */
  intro?: { heading: string; body: string } | null;
  /**
   * 오늘 처음 기분 체크에서 고른 낱말. mood_recheck 문항이 나란히 띄운다.
   * 기분 기록은 활동지가 아니라 moodEntries 에 있어서 여기로 받아 온다.
   */
  firstMood?: string;
  /** 맨 위 제목. 안 주면 차시 성격에 따라 "내 그림 설명하기" / "활동지 쓰기" */
  heading?: string;
  strokes: Stroke[];
  texts: TextItem[];
  value: WorksheetValue;
  onChange: (value: WorksheetValue) => void;
  onSubmit: () => Promise<void> | void;
  /**
   * 선생님 판정이 도착했을 때 위로 올린다 (제출 칸이 이미 폴링하고 있다).
   *
   * 「통과」면 수업 화면이 활동지 대신 끝난 화면을 띄운다. 여기서 그냥 지나 보내기만
   * 하고 판단은 수업 화면이 한다 — 활동지가 자기를 감출 이유는 없다.
   */
  onFeedback?: (feedback: { verdict?: string; chips: string[]; note: string }) => void;
  submitted: boolean;
  submitError: string;
  disabled?: boolean;
}

/** 앞말에 받침이 있을 때 / 없을 때 쓰는 조사 짝 */
const PARTICLE_PAIRS: Record<string, [string, string]> = {
  은: ["은", "는"],
  는: ["은", "는"],
  이: ["이", "가"],
  가: ["이", "가"],
  을: ["을", "를"],
  를: ["을", "를"],
  과: ["과", "와"],
  와: ["과", "와"],
};

/**
 * 문항 글에 박힌 {이름} 을 그 학생 이름으로 바꾼다.
 *
 * 6차시 수행평가 준비에서 "이야기 주인공을 내 이름으로 써라" 를 시킨다. 그때 안내가
 * "내 이름을 넣으세요" 이면 중1은 그냥 "나는" 이라고 쓴다. 예문에 자기 이름이 박혀
 * 나와야 무엇을 하라는 것인지 한 번에 안다.
 *
 * ## 조사까지 같이 고른다
 *
 * "{이름}은" 이라고 적어 두고 이름만 끼워 넣으면 받침 없는 이름에서 "이서은" 이 된다.
 * 자기 이름이 틀린 문장으로 화면에 떠 있으면 중1은 그 지시를 안 믿는다. 그래서
 * 이름 뒤에 붙은 조사도 받침을 보고 고른다 — 한글 음절은 (코드 - 가) % 28 이 0 이
 * 아니면 받침이 있다.
 *
 * 이름을 아직 모르면(불러오는 중) "내 이름" 으로 물러난다. 빈칸으로 두면
 * "2036년, 은 …" 같은 문장이 뜬다.
 */
function named(text: string, studentName: string, studentId = ""): string {
  let out = text;

  if (out.includes("{이름}")) {
    const name = studentName.trim() || "내 이름";
    const last = name.codePointAt(name.length - 1) ?? 0;
    const hasFinal = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0;

    out = out.replaceAll(/\{이름\}([은는이가을를과와])?/g, (_match, particle?: string) => {
      const pair = particle ? PARTICLE_PAIRS[particle] : undefined;
      return pair ? name + (hasFinal ? pair[0] : pair[1]) : name;
    });
  }

  /*
   * {학교계정} — 학교 마이크로소프트 계정 주소를 대신 만들어 준다.
   *
   * 「인간과 인공지능」 2차시에서 캔바 로그인에 시간이 제일 많이 갔다. 안내가
   * "26 뒤에 내 학번 5자리를 붙이세요" 였는데, 중1에게 이건 두 가지 일이다 —
   * 규칙을 이해하고, 서른 자짜리 주소를 오타 없이 치는 것. 스물두 명이면 그중 몇은
   * 반드시 틀리고, 틀린 학생은 왜 안 되는지 스스로 못 찾아 손을 든다.
   *
   * 화면이 이미 학번을 알고 있으므로 만들어서 보여준다. 규칙은 계속 옆에 적어 두되
   * 학생이 계산할 필요는 없게 한다.
   *
   * 학번을 아직 모르면(불러오는 중) 원래 안내 문구로 물러난다 — 빈칸이나
   * "26@..." 처럼 반쯤 만들어진 주소를 띄우면 그것을 그대로 쳐 넣는다.
   */
  if (out.includes("{학교계정}")) {
    const id = studentId.trim();
    out = out.replaceAll("{학교계정}", id ? `26${id}@jangpyung.sen.ms.kr` : "26 + 내 학번 5자리 @jangpyung.sen.ms.kr");
  }

  return out;
}

export function WorksheetView({
  questions: allQuestions,
  place,
  year,
  canDraw,
  sourceHints = DEFAULT_SOURCE_HINTS,
  carried,
  hideSubmit,
  hideSources,
  firstMood,
  studentName = "",
  studentId = "",
  intro,
  heading,
  strokes,
  texts,
  value,
  onChange,
  onSubmit,
  onFeedback,
  submitted,
  submitError,
  disabled,
}: WorksheetViewProps) {
  /*
   * 38차 역할별 단계: audience 가 붙은 문항은 대표 후보인지에 따라 골라 보인다
   * (후보=내 게임 고치기, 나머지=후보 게임 계속 하기·기록 도전). 역할을 읽기 전에는 둘 다 감춘다.
   */
  const role = useCandidateRole(allQuestions.some((question) => question.audience));
  const questions = allQuestions.filter((question) => !question.audience || question.audience === role);
  /**
   * 이 활동지의 제출 칸.
   *
   * 문항 차례대로 안 그리고 따로 빼 둔다 — 출처 아래에 붙어야 하기 때문이다
   * (아래 렌더 부분의 주석 참조).
   */
  const submitQuestion = questions.find((question) => question.kind === "submit");

  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  // 서버가 금칙어로 저장을 막은 칸 (게임 이름 칸). 그 칸 아래에 안내를 띄운다
  const [blocked, setBlocked] = useState<{ key: string; message: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaved = useRef(JSON.stringify(value));

  /*
   * 아직 서버에 안 올라간 변경이 있는가(디바운스 대기 중이거나 저장 중). AI 채점은 서버에 저장된
   * 답을 읽으므로, 저장이 끝나기 전에 누르면 옛 코드로 채점된다 — 저장될 때까지 채점 단추를 막는다.
   */
  const savePending = JSON.stringify(value) !== lastSaved.current;

  // 입력이 멈추면 조용히 올린다. 학생은 저장 버튼을 누를 생각을 하지 않는다.
  useEffect(() => {
    if (disabled) return;
    const serialized = JSON.stringify(value);
    if (serialized === lastSaved.current) return;

    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setState("saving");
      const response = await fetch("/api/student/artifact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: value.answers,
          traits: value.traits,
          sources: value.sources,
        }),
      });
      const result = await response.json();
      if (result.ok) {
        lastSaved.current = serialized;
        setBlocked(result.blocked ?? null);
        setState("saved");
      } else {
        setState("idle");
      }
    }, AUTOSAVE_MS);

    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [value, disabled]);

  function setAnswer(key: string, text: string) {
    onChange({ ...value, answers: { ...value.answers, [key]: text } });
  }

  /**
   * 앞 답으로 칸을 미리 채운다. 그리고 **앞 답이 바뀌면 따라서 고쳐 준다.**
   *
   * 읽기 전용으로 옆에 보여주기만 하면 학생은 그것을 손으로 옮겨 적는다. 45분에 뽑기까지
   * 가야 하는 수업에서 그 시간이 아깝고, 옮겨 적다가 내용이 달라지기도 한다.
   *
   * ## 되돌아가서 고친 것이 따라와야 한다
   *
   * 되돌아가기로 "꼭 필요한 기능" 을 고쳐 놓고 만들기 화면에 오면, 프롬프트는 옛 기능이
   * 적힌 채 그대로였다. 학생은 고쳤다고 생각하고 그대로 캔바에 넣는다 — 고친 것이
   * 결과물에 반영이 안 된다.
   *
   * 그렇다고 무조건 덮으면 학생이 프롬프트를 손봐 둔 것을 날린다. 그래서 **우리가 채워
   * 넣은 글 그대로인지** 를 기준으로 가른다 (`__auto_키` 에 마지막으로 채운 글을 남겨 둔다).
   *  · 손대지 않았으면 → 조용히 다시 만든다. 학생은 늘 최신 프롬프트를 본다
   *  · 손댔으면 → 덮지 않고, 아래에 "다시 만들기" 단추만 띄운다 (canRefresh)
   *
   * 일부러 지운 칸도 되살리지 않는다 — 지웠는데 다음 렌더에서 살아나면 지울 수가 없다.
   */
  useEffect(() => {
    if (disabled) return;

    const next: Record<string, string> = {};
    for (const question of questions) {
      if (!question.prefillTemplate) continue;

      const fresh = renderPrefill(question.prefillTemplate, value.answers);
      if (!fresh) continue;

      const current = value.answers[question.key] ?? "";
      const auto = value.answers[autoKeyOf(question.key)] ?? "";

      // 아직 한 번도 안 채웠고 칸이 비어 있다 → 처음 채운다
      const firstFill = !current.trim() && !auto;
      // 우리가 채운 그대로다 → 앞 답이 바뀌었으면 따라서 고친다
      const untouched = current === auto && current !== fresh;

      if (!firstFill && !untouched) continue;
      next[question.key] = fresh;
      next[autoKeyOf(question.key)] = fresh;
    }

    if (Object.keys(next).length > 0) {
      onChange({ ...value, answers: { ...value.answers, ...next } });
    }
  }, [questions, value, disabled, onChange]);

  /**
   * "다시 만들기" 단추를 띄울 칸인가.
   *
   * 앞 답이 바뀌었는데 **자동 갱신이 안 되는** 경우에만 뜬다 — 학생이 직접 손봤거나
   * 일부러 지운 칸이다. 손대지 않은 칸은 위 effect 가 알아서 고치므로 여기서 걸리지 않는다.
   */
  function canRefresh(question: WorksheetQuestion): boolean {
    if (!question.prefillTemplate || disabled) return false;
    const fresh = renderPrefill(question.prefillTemplate, value.answers);
    if (!fresh) return false;
    const current = value.answers[question.key] ?? "";
    return fresh !== current && current !== (value.answers[autoKeyOf(question.key)] ?? "");
  }

  /** 학생이 손본 프롬프트를 앞 답으로 다시 만든다 (canRefresh 일 때만 단추가 보인다) */
  function refreshPrefill(question: WorksheetQuestion) {
    const fresh = renderPrefill(question.prefillTemplate ?? "", value.answers);
    if (!fresh) return;
    onChange({
      ...value,
      answers: {
        ...value.answers,
        [question.key]: fresh,
        [autoKeyOf(question.key)]: fresh,
      },
    });
  }

  /** 7차시 제출 칸의 「그 칸으로」 가 쓴다 */
  const jumpToField = useJumpToField();

  /** 방금 복사한 칸 — 눌렀는데 아무 일도 안 일어난 것처럼 보이면 또 누른다 */
  const [copied, setCopied] = useState("");
  // 순서 잠금이 있는 링크(enabledAfterOpen)를 위해, 이 화면에서 연 링크의 key 를 모아 둔다.
  const [openedLinks, setOpenedLinks] = useState<Set<string>>(new Set());

  /**
   * @param mark  「복사됐어요」를 어느 단추에 띄울지. 한 문항에 단추가 둘일 수 있다
   * @param text  복사할 글
   * @param fieldId  복사가 막혔을 때 대신 골라 줄 칸
   */
  async function copy(mark: string, text: string, fieldId: string) {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(mark);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      /*
       * 클립보드가 막히는 경우가 있다 (창이 포커스를 안 받았거나 브라우저 설정).
       *
       * 그냥 삼키면 학생 눈에는 **눌렀는데 아무 일도 안 일어난 것**으로 보이고,
       * 그러면 계속 누른다. 대신 칸의 글자를 통째로 선택해 준다 —
       * 그 상태에서 Ctrl+C 한 번이면 되고, 무엇을 하라는지도 눈에 보인다.
       */
      const field = document.getElementById(fieldId);
      if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
        field.focus();
        field.select();
      }
      setCopied(`${mark}__manual`);
      setTimeout(() => setCopied(""), 4000);
    }
  }

  function toggleTrait(trait: string) {
    const next = value.traits.includes(trait)
      ? value.traits.filter((item) => item !== trait)
      : [...value.traits, trait];
    onChange({ ...value, traits: next });
  }

  /*
    사례 확정 게이트 (11차시). confirmLock 문항(사례 고르기)이 있는데 아직 확정
    (`${key}__locked` = "1")되지 않았다면, 그 문항 하나만 빼고 나머지 입력 칸을 잠근다.
    사례를 확정해야 비로소 1번부터 답을 쓸 수 있다. confirmLock 문항이 없는 차시는
    confirmGate 가 없어 gateLocked 가 늘 false — 아무 영향이 없다.
  */
  const confirmGate = questions.find((question) => question.confirmLock === true);
  const gateLocked =
    !!confirmGate && (value.answers[`${confirmGate.key}__locked`] ?? "") !== "1";
  // 문항 렌더 안에서 disabled 를 게이트로 덧씌우기 위해, 바깥 값을 따로 잡아 둔다.
  const disabledBase = disabled;

  return (
    <section className="flex flex-col gap-6">
      {/*
        머리글은 셋 중 하나다.
         · 차시가 정한 문구 (intro) — 그림을 재료로 다른 글을 쓰는 활동지가 있다
         · 단계 이름 (heading) — 한 시간에 여러 활동지를 지나는 선택과목
         · 기본값 — 그림을 설명하는 활동지
      */}
      <div>
        <h2 className="t-display">
          {intro?.heading ?? heading ?? (canDraw ? "내 그림 설명하기" : "활동지 쓰기")}
        </h2>
        <p className="t-body mt-2 whitespace-pre-line">
          {intro?.body ??
            (canDraw
              ? `${year}년의 ${place || "내가 고른 장소"} — 무엇을 그렸는지 적어 주세요.`
              : questions.every((question) => question.kind?.startsWith("explore_") || question.kind?.startsWith("contest_"))
                ? "" // 41차: 답을 쓰는 칸이 없다. 안내는 칸 안에 있다
                : "아래 질문에 차례로 답해 주세요. 쓰는 동안 자동으로 저장돼요.")}
        </p>
      </div>

      {/*
        그림을 위에 띄워 둔다. 자기가 뭘 그렸는지 보면서 써야 답이 구체적으로 나온다.

        높이를 화면의 3분의 1로 묶는다. 폭에만 맞추면 넓은 화면에서 미리보기 하나가
        976px을 먹어(1366×768에서 실측) 첫 질문조차 보이지 않는다. 여기서는 그리는 게
        아니라 보고 쓰는 것이므로, 그림보다 질문이 보이는 편이 낫다.
      */}
      {/*
        지난 차시에 쓴 답. 고쳐 쓰는 칸이 아니라 **보고 이어 쓰라고** 띄운다.
        5차시가 "내 희망 직업" 에서 출발하는데 그 답은 4차시에 이미 있다.
      */}
      {carried && carried.rows.length > 0 && (
        <div className="flex flex-col gap-1 rounded-lg bg-cream px-4 py-3">
          <p className="t-caption">{carried.heading}</p>
          {carried.rows.map((row) => (
            <p key={row.label} className="t-body-sm">
              <span className="font-semibold">{row.label} · </span>
              {row.value}
            </p>
          ))}
        </div>
      )}

      {/* 그림이 없는 차시(4차시 직업 조사)에서는 빈 흰 상자만 남는다 — 아예 뺀다 */}
      {(strokes.length > 0 || texts.length > 0) && (
        <div className="flex justify-center rounded-lg border border-line p-2">
          <ArtifactCanvas
            strokes={strokes}
            texts={texts}
            pixelWidth={640}
            className="h-auto max-h-[32dvh] w-auto max-w-full rounded bg-white"
          />
        </div>
      )}

      {/*
        id 를 문항 래퍼에 붙인다.
        7차시 제출 칸의 「그 칸으로」 가 이것으로 찾아간다 (submit-panel 의 useJumpToField).
        안쪽에서 쓰는 `ws-` 접두사와 겹치지 않게 `q-` 로 둔다.
      */}
      {/*
        제출 칸만 빼고 그린다. 그 칸은 출처 아래에 따로 붙인다.

        문항 차례대로 두면 제출 단추가 출처 **위**에 서고, 그 아래에 활동지 공통
        「다 했어요」 가 또 하나 뜬다. 한 화면에 내는 단추가 둘이면 학생은 어느 것이
        진짜인지 모른다 — 실제로 2차를 낸 줄 알고 기다린 학생이 있었다.
      */}
      {questions
        .filter((question) => question.kind !== "submit")
        .map((question) => {
          /*
            사례 확정 전에는 이 문항 입력을 잠근다 (사례 고르기 문항 자신은 제외).
            이 블록 안에서 disabled 를 게이트 값으로 덧씌워, 아래 모든 입력 칸이 함께 잠긴다.
          */
          const disabled = disabledBase || (gateLocked && question.confirmLock !== true);
          return (
        <div key={question.key} id={`q-${question.key}`} className="flex flex-col gap-2">
          {/*
            note 는 답할 것이 없다. label 로 두면 눌렀을 때 엉뚱한 칸에 커서가 가고,
            읽는 프로그램에는 "답이 없는 입력칸" 으로 들린다.
          */}
          {question.kind === "note" ||
          question.kind === "scale_result" ||
          question.kind === "case_story" ? (
            // scale_result·case_story 도 답할 칸이 없어 note 처럼 제목으로만 둔다 (아래 박스)
            <p className="block bg-cream t-subhead">
              {named(question.label, studentName, studentId)}
            </p>
          ) : /* 제목 없이 답만 다시 보여주는 경우가 있다 (앞 문항 바로 아래에 붙일 때) */
          question.kind === "echo" && !question.label ? null : (
            <label htmlFor={`ws-${question.key}`} className="block bg-cream t-subhead">
              {named(question.label, studentName, studentId)}
            </label>
          )}
          {/* imageSide 가 있으면 설명과 그림을 한 묶음(좌우 배치)으로 그리므로 여기선 설명을 뺀다 */}
          {question.hint && !(question.imageSide && question.imageUrl) && (
            <p className="t-note whitespace-pre-line">
              {named(question.hint, studentName, studentId)}
            </p>
          )}

          {/*
            차시가 주는 그림 (교실배치도처럼 보고 답해야 하는 것).

            답하는 칸 바로 위에 둔다. 새 창으로 띄우면 학생이 그 창에서 안 돌아오고,
            돌아와도 그림을 다시 못 찾는다.

            imageSide 가 있으면 넓은 화면(md+)에서 설명과 그림을 좌우로 나눈다 — 설명은
            늘 먼저(모바일에선 위), 그림은 오른쪽(또는 왼쪽) 절반. 스마트폰 폭에선 세로로
            쌓인다. 없으면 지금처럼 설명 아래에 그림을 깐다(imageWidth 가 너비를 정한다).
          */}
          {question.imageSide && question.imageUrl ? (
            <div
              className={`flex flex-col gap-3 md:items-start md:gap-5 ${
                question.imageSide === "left" ? "md:flex-row-reverse" : "md:flex-row"
              }`}
            >
              {question.hint && (
                <p className="t-note whitespace-pre-line md:flex-1">
                  {named(question.hint, studentName, studentId)}
                </p>
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={question.imageUrl}
                alt={question.imageAlt || question.label || "참고 그림"}
                // 기본은 넓은 화면에서 1/2 너비, "third" 면 1/3. 높이는 h-auto 라 비율대로 줄어든다.
                className={`h-auto w-full rounded-lg border border-line bg-white md:shrink-0 ${
                  question.imageSideWidth === "third" ? "md:w-1/3" : "md:w-1/2"
                }`}
              />
            </div>
          ) : (
            question.imageUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={question.imageUrl}
                alt={question.imageAlt || question.label || "참고 그림"}
                // 기본은 카드 너비를 꽉 채운다. "half" 면 절반만 — 작은 도식이 화면을 다 먹지 않게.
                className={`h-auto rounded-lg border border-line bg-white ${
                  question.imageWidth === "half" ? "w-full max-w-[50%]" : "w-full"
                }`}
              />
            )
          )}

          {/*
            정해진 글을 복사하게 한다 (학교 계정 주소).

            읽기 전용 칸으로 함께 그리는 이유가 둘이다. 하나는 복사가 막히는 기기에서
            이 칸을 골라 주는 것으로 물러날 수 있다는 것 (아래 copy 의 폴백).
            다른 하나는 무엇이 복사됐는지 눈에 보인다는 것 — 안 보이면 눌러 놓고도
            제대로 됐는지 몰라서 또 누른다.

            치환을 여기서도 건다. 그래야 학생마다 자기 계정 주소가 복사된다.
          */}
          {question.copyText && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                id={`ws-copy-${question.key}`}
                type="text"
                readOnly
                value={named(question.copyText, studentName, studentId)}
                onFocus={(event) => event.currentTarget.select()}
                className="field t-body-sm min-w-0 flex-1 font-semibold"
              />
              <button
                type="button"
                onClick={() =>
                  void copy(
                    `${question.key}__text`,
                    named(question.copyText ?? "", studentName, studentId),
                    `ws-copy-${question.key}`,
                  )
                }
                className="pill pill-secondary t-body-sm shrink-0"
              >
                {copied === `${question.key}__text`
                  ? "복사됐어요"
                  : copied === `${question.key}__text__manual`
                    ? "골라 뒀어요 — Ctrl+C"
                    : "복사하기"}
              </button>
            </div>
          )}

          {/*
            읽기용 코드 블록 — 고쳐 쓸 스타터 코드 (프로그래밍 단원, 12차~).

            readonly 등폭 textarea 라 파이썬 들여쓰기가 그대로 보존된다 (hint 의
            whitespace-pre-line 은 여러 칸 공백을 뭉개서 파이썬에 못 쓴다). 복사 단추는
            copyText 와 같은 폴백을 쓴다 — 클립보드가 막히면 칸을 골라 준다. 학생은 이걸
            복사해 외부 편집기에 붙여 고쳐 쓴다.
          */}
          {question.code && (
            <div className="flex flex-col gap-2">
              <textarea
                id={`ws-code-${question.key}`}
                readOnly
                value={question.code}
                rows={question.code.split("\n").length}
                spellCheck={false}
                onFocus={(event) => event.currentTarget.select()}
                className="field font-mono text-sm"
              />
              {/*
                직접 타이핑 차시(noCopy)는 복사 단추를 숨긴다 — 참고 코드는 읽기용으로 보이되
                학생이 복사 대신 손으로 친다. noCopy 가 없거나 false 면 지금 그대로 단추가 뜬다.
              */}
              {!question.noCopy && (
                <button
                  type="button"
                  onClick={() =>
                    void copy(`${question.key}__code`, question.code ?? "", `ws-code-${question.key}`)
                  }
                  className="pill pill-secondary t-body-sm self-start"
                >
                  {copied === `${question.key}__code`
                    ? "복사됐어요"
                    : copied === `${question.key}__code__manual`
                      ? "골라 뒀어요 — Ctrl+C"
                      : "코드 복사하기"}
                </button>
              )}
            </div>
          )}

          {/*
            주소를 글자로 보여주지 않고 누를 수 있게 한다. 캔바 초대 주소는 토큰이 붙어
            100자가 넘어서, 옮겨 적으라고 하면 그 자리에서 수업이 멈춘다.
            새 창으로 연다 — 같은 창에서 나가면 쓰던 답이 날아간다.
          */}
          {question.linkUrl &&
            (question.enabledAfterOpen && !openedLinks.has(question.enabledAfterOpen) ? (
              // 순서 잠금: 앞 링크를 아직 안 열었으면 비활성 — 누를 수 없다.
              <div className="flex flex-col gap-1">
                <span className="pill pill-block cursor-not-allowed text-center opacity-40">
                  {question.linkLabel || "열기"}
                </span>
                <span className="t-caption">앞의 ① 미로를 먼저 열면 여기가 열려요.</span>
              </div>
            ) : question.enabledWhen &&
              !question.enabledWhen.every((cond) => {
                // 답값 잠금: 조건 answers[key] 가 정해진 값이어야 열린다 (여러 개면 모두 AND).
                const got = (value.answers[cond.key] ?? "").trim();
                return Array.isArray(cond.equals) ? cond.equals.includes(got) : got === cond.equals;
              }) ? (
              <div className="flex flex-col gap-1">
                <span className="pill pill-block cursor-not-allowed text-center opacity-40">
                  {question.linkLabel || "열기"}
                </span>
                <span className="t-caption">
                  {question.enabledWhenNote || "아직 잠겨 있어요."}
                </span>
              </div>
            ) : (
              <a
                href={question.linkUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() =>
                  setOpenedLinks((prev) => {
                    const next = new Set(prev);
                    next.add(question.key);
                    return next;
                  })
                }
                className="pill pill-primary pill-block text-center"
              >
                {question.linkLabel || "열기"}
              </a>
            ))}

          {/*
            낱말 보기. 힌트 한 줄로는 모자란 질문에만 붙는다.
            힌트 **아래** 입력칸 **위** 자리다 — 읽고 나서 바로 쓰게 된다.
          */}
          {question.examples && question.examples.length > 0 && (
            <TechExampleChips items={question.examples} note={question.examplesNote} />
          )}

          {question.kind === "note" ? null : question.kind === "case_story" ? (
            /*
              고른 사례의 고정 지문만 펼친다 (11차시). storySourceKey 칸의 답과
              stories[].match 를 견줘 하나만 보여준다. 안 고르면 안내만 — 고르지 않은
              사례의 이야기는 감춘다(수행평가라 하나에 집중).
            */
            (() => {
              const picked = (value.answers[question.storySourceKey ?? ""] ?? "").trim();
              const story = (question.stories ?? []).find((row) => row.match === picked);
              if (!story) {
                return (
                  <p className="t-note">
                    먼저 위에서 사례를 하나 고르세요. 고른 사례의 이야기가 여기에 나타납니다.
                  </p>
                );
              }
              return (
                <div className="flex flex-col gap-3 rounded-lg border-2 border-ink bg-surface px-4 py-4">
                  {story.image && (
                    /* 사례 삽화(4컷 만화). 지문 위에 크게 띄워 상황을 먼저 눈으로 잡게 한다 */
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={story.image}
                      alt="사례 상황 만화"
                      className="h-auto w-full rounded-md border border-line bg-white"
                    />
                  )}
                  <p className="t-body whitespace-pre-line">{story.text}</p>
                </div>
              );
            })()
          ) : question.kind === "echo" && question.echoCompact ? (
            /*
              앞 단계 답 모아 보기 - 작은 글씨 + 「전부 복사하기」 (34차 ⑤ 구현).
              화면의 답(value.answers)에서 바로 읽어서, 앞 단계로 가 고치면 여기도 곧바로 바뀐다.
            */
            (() => {
              const rows = (question.echoKeys ?? []).map((row) => ({
                label: row.label,
                text: listDisplay((value.answers[row.key] ?? "").trim()),
              }));
              const all = rows.filter((r) => r.text).map((r) => `${r.label}: ${r.text}`).join("\n");
              const mark = `${question.key}__echoall`;
              return (
                <div className="flex flex-col gap-2 rounded-lg bg-cream px-3 py-2">
                  <ul className="flex flex-col gap-0.5">
                    {rows.map((r) => (
                      <li key={r.label} className="t-caption whitespace-pre-wrap">
                        <span className="font-semibold">{r.label}: </span>
                        {r.text || <span className="text-muted">(아직 안 썼어요)</span>}
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copy(mark, all, `ws-echoall-${question.key}`)}
                      disabled={!all}
                      className="pill pill-secondary t-body-sm disabled:opacity-40"
                    >
                      {copied === mark ? "복사됐어요" : copied === `${mark}__manual` ? "골라 뒀어요 - Ctrl+C" : "전부 복사하기"}
                    </button>
                  </div>
                  <textarea
                    id={`ws-echoall-${question.key}`}
                    readOnly
                    value={all}
                    tabIndex={-1}
                    aria-hidden
                    className="sr-only"
                  />
                </div>
              );
            })()
          ) : question.kind === "echo" ? (
            /*
              앞 단계에서 쓴 답. 고치는 칸이 아니라 **보고 옮겨 적으라고** 띄운다.
              한 시간에 여러 단계를 지나면 앞 단계 답이 화면에서 사라지는데,
              되돌아가기가 꺼진 수업에서는 학생이 볼 방법이 아예 없다.
            */
            <div className="flex flex-col gap-1 rounded-lg bg-cream px-4 py-3">
              {(question.echoKeys ?? []).map((row) => {
                // 주소 칸(build_url·song_url 등, URL_ANSWER_KEYS)은 저장된 값에 스킴이 없어도
                // 눌리게 https:// 를 채운다. 다른 칸은 자유 서술이라 손대지 않는다 — 붙였다간
                // 문장이 링크로 둔갑한다.
                const stored = (value.answers[row.key] ?? "").trim();
                // list 문항 답(문자열 배열 JSON)은 사람이 읽게 " · " 로 잇는다. 아니면 그대로
                const raw = listDisplay(stored);
                const written = URL_ANSWER_KEYS.has(row.key) ? normalizeUrl(stored) : raw;
                return (
                  <p key={row.key} className="t-body-sm">
                    <span className="font-semibold">{row.label} · </span>
                    {/* 안 쓴 칸은 비워 두지 않는다 — 빈 줄만 보면 고장으로 읽는다 */}
                    {!written && <span className="text-muted">(아직 안 썼어요)</span>}
                    {/*
                      주소는 눌러서 열 수 있게 한다. "만든 화면을 띄워 놓고 답해 주세요" 라고
                      해 놓고 주소를 글자로만 보여주면 학생이 손으로 옮겨 적는다.
                      새 창으로 연다 — 여기서 나가면 쓰던 답이 날아간다.
                    */}
                    {/*
                      사진 칸을 되보여 줄 때는 사진으로 그린다. 데이터 URL 이라
                      글자로 찍으면 base64 십팔만 자가 화면에 쏟아진다 (image-field 참조).
                    */}
                    {written &&
                      (written.startsWith("data:image/") ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={written}
                          alt={row.label}
                          className="mt-1 h-auto w-full rounded border border-line bg-white"
                        />
                      ) : /^https?:\/\//.test(written) ? (
                        <a
                          href={written}
                          target="_blank"
                          rel="noreferrer"
                          className="break-all underline"
                        >
                          {written}
                        </a>
                      ) : (
                        /*
                          평문 답. row.copy 인 칸(예: 학생이 쓴 Suno 프롬프트)만 복사 단추를
                          붙인다 — 자기 답을 복사해 다른 곳(Suno)에 붙여넣게. copyText 와 같은
                          꼴(읽기 전용 칸 + 단추, 막히면 골라 주기 폴백)로 copy() 를 재사용한다.
                          row.copy 가 없으면 이 조각은 그려지지 않아 기존 echo 와 완전히 같다.
                        */
                        <>
                          {written}
                          {row.copy && (
                            <span className="mt-1 flex flex-wrap items-center gap-2">
                              <input
                                id={`ws-echo-${question.key}-${row.key}`}
                                type="text"
                                readOnly
                                value={written}
                                onFocus={(event) => event.currentTarget.select()}
                                className="field t-body-sm min-w-0 flex-1 font-semibold"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void copy(
                                    `${question.key}__echo__${row.key}`,
                                    written,
                                    `ws-echo-${question.key}-${row.key}`,
                                  )
                                }
                                className="pill pill-secondary t-body-sm shrink-0"
                              >
                                {copied === `${question.key}__echo__${row.key}`
                                  ? "복사됐어요"
                                  : copied === `${question.key}__echo__${row.key}__manual`
                                    ? "골라 뒀어요 — Ctrl+C"
                                    : "복사하기"}
                              </button>
                            </span>
                          )}
                        </>
                      ))}
                  </p>
                );
              })}
            </div>
          ) : question.kind === "ai_review" ? (
            <AiReviewPanel
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onResult={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
              // 단계 점검 모드(33차, reviewRubric)는 질문만이 아니라 오탈자·분량·문맥 점검이 먼저 와서 제목을 바꾼다
              heading={question.reviewRubric ? "AI 검토 결과" : undefined}
            />
          ) : question.kind === "rows" ? (
            <RowsField
              value={value.answers[question.key] ?? ""}
              columns={question.rowColumns ?? []}
              maxRows={question.maxRows ?? 10}
              onChange={(next) => setAnswer(question.key, next)}
              disabled={disabled}
            />
          ) : question.kind === "list" ? (
            <ListField
              value={value.answers[question.key] ?? ""}
              minItems={question.minItems ?? 2}
              maxItems={question.maxItems ?? 6}
              addLabel={question.addLabel}
              placeholder={question.itemPlaceholder}
              noPaste={question.noPaste}
              onChange={(next) => setAnswer(question.key, next)}
              disabled={disabled}
            />
          ) : question.kind === "cloze" ? (
            <ClozeField
              value={value.answers[question.key] ?? ""}
              lines={question.clozeLines ?? []}
              questionKey={question.key}
              gradeEnabled={question.clozeGrade}
              onChange={(next) => setAnswer(question.key, next)}
              disabled={disabled}
            />
          ) : question.kind === "image" ? (
            <ImageField
              value={value.answers[question.key] ?? ""}
              onChange={(next) => setAnswer(question.key, next)}
              disabled={disabled}
            />
          ) : question.kind === "scam_sim" ? (
            /*
              답으로 남는 것은 "2/3" 한 줄뿐이다. 무엇을 눌렀는지는 안 남긴다 —
              틀린 것이 기록된다고 생각하면 찍지 않고 옆을 본다 (scam-sim 참조).
            */
            <ScamSim
              scenes={question.scenes ?? []}
              value={value.answers[question.key] ?? ""}
              onChange={(next) => setAnswer(question.key, next)}
              disabled={disabled}
            />
          ) : question.kind === "masking" ? (
            <MaskingField
              lines={question.maskLines ?? []}
              value={value.answers[question.key] ?? ""}
              onChange={(next) => setAnswer(question.key, next)}
              disabled={disabled}
            />
          ) : question.kind === "typing_game" ? (
            /* 파이썬 타자 게임 — 최고점 한 줄만 answers 에 저장(리더보드가 읽음) */
            <TypingGame
              prompts={question.typingPrompts}
              typingUrl={question.typingUrl}
              value={value.answers[question.key] ?? ""}
              onChange={(next) => setAnswer(question.key, next)}
              disabled={disabled}
            />
          ) : question.kind === "diagnostic" ? (
            /* 진단평가 자동 채점 — 최고점 한 줄만 answers 에 저장(리더보드가 읽음) */
            <DiagnosticQuiz
              items={question.diagnosticItems ?? []}
              value={value.answers[question.key] ?? ""}
              onChange={(next) => setAnswer(question.key, next)}
              disabled={disabled}
            />
          ) : question.kind === "teacher_note" ? (
            /*
              선생님 말은 답이 아니라 받아 보는 것이라 answers 에 안 담는다.
              화면이 직접 조회해서 그린다 (teacher-note-panel).
            */
            <TeacherNotePanel />
          ) : question.kind === "received_feedback" ? (
            /*
              지금까지 받은 피드백 셋(AI·선생님·친구)을 읽기 전용 표로 모아 보여준다.
              답이 아니라 참고용이라 answers 에 안 담는다 — 화면이 직접 조회해 그린다
              (received-feedback-panel). 본인 것만 오고, 친구 신원은 안 나온다.
            */
            <ReceivedFeedbackPanel />
          ) : question.kind === "emotion_lens" ? (
            <EmotionLensPanel
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onResult={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "comfort_bot" ? (
            /*
              감정 위로 챗봇 — 학생이 설계한 챗봇과 대화한다. 대화는 저장되고 교사가 열람하며,
              화면에 "이 대화는 선생님이 볼 수 있어요" 를 항상 띄운다(투명성). 서버가 위기 신호를
              Gemini 앞에서 거른다 (comfort-bot-panel · /api/student/comfort-bot).
            */
            <ComfortBotPanel
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onResult={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
              notice={question.botNotice}
            />
          ) : question.kind === "vibe_code" ? (
            /*
              바이브 코딩 — 학생이 원하는 기능을 프롬프트로 적으면 서버가 Gemini 를 불러 전체 코드 +
              설명을 돌려준다. 프롬프트·답은 저장되고 교사가 열람하며, "선생님이 볼 수 있어요" 를 항상
              띄운다(투명성). 학번·이름은 Gemini 로 안 보낸다 (vibe-code-panel · /api/student/vibe-code).
            */
            <VibeCodePanel
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onResult={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
              target={question.vibeTarget}
              projectNoun={question.vibeNoun}
              examplePrompt={question.vibePlaceholder}
              promptLabel={question.vibePromptLabel}
              sendLabel={question.vibeSendLabel}
              continueEnabled={question.vibeContinue === true}
              continueRaw={
                question.vibeContinueFromKey ? value.answers[question.vibeContinueFromKey] ?? "" : ""
              }
              promptSeed={
                question.vibePromptFrom?.length
                  ? buildPromptFrom(question.vibePromptIntro ?? "", question.vibePromptFrom, value.answers)
                  : ""
              }
            />
          ) : question.kind === "ai_feedback" ? (
            /*
              나 전달법·공감 문장·갈등 분석에 AI 가 따뜻한 피드백을 준다. 형식이 잘 갖춰졌으면
              "잘했어요", 부족하면 어느 부분을 어떻게 고칠지 힌트 — 채점이 아니다. 서버가 앞 칸
              답을 모아 보내고(학번·이름 제외), 위기 신호는 Gemini 앞에서 막는다
              (ai-feedback-panel · /api/student/ai-feedback).
            */
            <AiFeedbackPanel
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onResult={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
              codeMode={question.feedbackVariant === "code"}
              savePending={savePending}
            />
          ) : question.kind === "dilemma_game" ? (
            /*
              반복 죄수의 딜레마 훅(공동체 활동 도입). 컴퓨터(팃포탯)와 반복 게임을 하고
              결과(라운드별 선택·총점)만 answers 에 저장한다 — 계산·진행은 컴포넌트 안에서
              (dilemma-game). 서버·Gemini 를 쓰지 않는다.
            */
            <DilemmaGame
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
              rounds={question.dilemmaRounds}
            />
          ) : question.kind === "relay_draw" ? (
            /*
              릴레이(한 장 이어) 그림 — 모둠이 포털 내장 그림판으로 한 그림을 학번 순 턴제로
              이어 그린다. 모둠·턴·이미지는 서버(relayGroups)에 있고 폴링으로 따라온다. 답
              (answers)에 저장하지 않는다(모둠 공용) — 감정/게임 답과 분리 (relay-panel).
            */
            <RelayPanel />
          ) : question.kind === "streams_solo" ? (
            /*
              STREAMS 개인전(공동체 활동). 한 장씩 뽑아 20칸에 배치, 오름차순 구간을 채점한다.
              계산·진행은 컴포넌트 안에서(streams.ts 엔진), 최고 점수만 answers 에 저장한다 —
              서버·Gemini 를 쓰지 않는다 (streams-solo).
            */
            <StreamsSolo
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "led_animator" ? (
            /*
              LED 애니메이터 — 5x5 격자를 클릭으로 그려 프레임을 쌓고 '코드 생성' 으로 MakeCode
              Python 전체 코드를 뽑아 복사한다. 순수 클라이언트(서버·AI 없음), 상태는 answers 에
              JSON 으로 저장된다 (led-animator · 24차).
            */
            <LedAnimator
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "dice_builder" ? (
            /*
              주사위 코드 조립기 — 눈 1~6을 5×5 격자에 자유로 그리고(기준 눈 참고), 분기를 드롭다운으로
              조립해 '코드 생성' 으로 흔들기+randint+if/elif/else+show_leds 전체 코드를 뽑는다. 순수
              클라이언트(서버·AI 없음), 격자·분기는 answers 에 JSON 자동저장(제출칸 없음) (dice-builder · 26차).
            */
            <DiceBuilder
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "rps_sim" ? (
            /* 27차 미션1 — A/B 순환 시뮬레이터 + 코드 생성(제출칸 없음) (rps-builders) */
            <RpsSim
              raw={value.answers[question.key] ?? ""}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "rps_fill" ? (
            /* 27차 미션2 — 정답 입력 → (★미션★) 끼워 코드 생성(제출칸 없음) (rps-builders) */
            <RpsFill
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "rps_judge" ? (
            /* 27차 미션3 — 9가지 경우 드롭다운 빌더 → 판정 코드 생성(제출칸 없음) (rps-builders) */
            <RpsJudge
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "html_play" ? (
            /* 36차 ③ 미리보기 - HTML 게임을 붙여넣고 포털 안 sandbox 로 실행 (html-play-field) */
            <HtmlPlayField
              value={value.answers[question.key] ?? ""}
              onChange={(raw) => setAnswer(question.key, raw)}
              maxLength={question.maxLength}
              vibeRaw={question.htmlFromVibeKey ? value.answers[question.htmlFromVibeKey] ?? "" : ""}
              disabled={disabled}
            />
          ) : question.kind === "games_board" ? (
            /* 36차 첫 활동 - 게임 모음 카드와 피드백 댓글을 그대로 (game-board). 오늘 단 피드백 수도 */
            <GameBoard countSince={new Date(new Date().toDateString()).getTime()} />
          ) : question.kind === "game_vote" || question.kind === "game_vote_result" ? (
            /* 37차 우리 반 대표 게임 투표·발표 - 익명 목록·표는 서버(gameVotes), answers 에 안 남는다 (game-vote-panel) */
            <GameVotePanel mode={question.kind === "game_vote" ? "vote" : "result"} />
          ) : question.kind === "explore_play" || question.kind === "explore_vote" || question.kind === "explore_summary" ? (
            /* 41차 모든 게임 해 보기와 투표 - 익명 목록·기록은 서버(exploreVotes), answers 에 안 남는다 (explore-vote-panel) */
            <ExploreVotePanel
              mode={question.kind === "explore_play" ? "play" : question.kind === "explore_vote" ? "vote" : "summary"}
            />
          ) : question.kind === "contest_play" || question.kind === "contest_result" ? (
            /* 42차 2차 반대항전 - 기록은 서버(contestRoundScores), answers 에 안 남는다 (contest-round-panel) */
            <ContestRoundPanel mode={question.kind === "contest_play" ? "play" : "result"} />
          ) : question.kind === "my_feedback" ? (
            /* 38차 내 게임에 온 피드백 모아 보기 - 갤러리 API received, answers 에 안 남는다 (my-feedback-list) */
            <MyFeedbackList />
          ) : question.kind === "candidate_gallery" ? (
            /* 38차 후보 게임 계속 하기·기록 도전 - 감상 화면을 활동지 안에 그대로 띄운다 */
            <CandidateGallery disabled={disabled} scope={question.galleryScope} />
          ) : question.kind === "code_fill" ? (
            /* 28차 — 고정 코드 readonly + {{토큰}} 자리만 인라인 2줄 편집칸 → 완성 코드 복사 (code-fill) */
            <CodeFill
              questionKey={question.key}
              raw={value.answers[question.key] ?? ""}
              template={question.codeTemplate ?? ""}
              slots={question.codeSlots ?? []}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "code_choose" ? (
            /* 31차 미션② — 좌(참조 '변수 하나하나' 코드) · 우(리스트 코드, 빈칸은 보기 선택) (code-choose) */
            <CodeChoose
              raw={value.answers[question.key] ?? ""}
              template={question.codeTemplate ?? ""}
              refTemplate={question.codeRefTemplate ?? ""}
              refLabel={question.codeRefLabel}
              chooseLabel={question.codeChooseLabel}
              slots={question.codeSlots ?? []}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "class_poll" ? (
            /* 반 전체 밸런스 투표(윈윈 게임·집단지성 퀴즈). 상태는 서버(classPolls), answers 에 저장하지 않는다 */
            <ClassPoll pollKey={question.key} />
          ) : question.kind === "streams_broadcast" ? (
            /*
              STREAMS 동기화 개인전(교사 주도). 교사가 뽑은 숫자를 전원이 같은 순서로 받아 각자
              판에 놓는다(공용 덱·개인 판). 상태는 서버(streamsMatches·streamsBoards)에 있고
              폴링으로 따라온다 — answers 에 저장하지 않는다(감정/갤러리와 분리). RelayPanel 처럼
              학생·세션은 쿠키로 서버가 판단하므로 props 없이 렌더한다 (streams-broadcast).
            */
            <StreamsBroadcast />
          ) : question.kind === "rules_result" ? (
            /*
              「우리 학교 규칙」 완성 지면(읽기 전용, 학급 공용). 교사가 완성하면 학생 화면에
              같은 표가 폴링으로 나타난다 — 개인 답이 아니라 공동체 산출물이라 answers 에
              저장하지 않는다 (rules-result-panel · /api/student/rules-result).
            */
            <RulesResultPanel />
          ) : question.kind === "emotion_quiz" ? (
            <EmotionQuiz
              question={question}
              raw={value.answers[question.key] ?? ""}
              onResult={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "mood_recheck" ? (
            <MoodRecheck
              value={value.answers[question.key] ?? ""}
              firstMood={firstMood ?? ""}
              onChange={(mood) => setAnswer(question.key, mood)}
              disabled={disabled}
            />
          ) : question.kind === "traits" ? (
            <div className="flex flex-wrap gap-2" id={`ws-${question.key}`}>
              {TRAITS.map((trait) => {
                const on = value.traits.includes(trait);
                return (
                  <button
                    key={trait}
                    type="button"
                    onClick={() => toggleTrait(trait)}
                    aria-pressed={on}
                    disabled={disabled}
                    className={`pill t-body ${on ? "pill-primary" : "pill-secondary"}`}
                  >
                    {trait}
                  </button>
                );
              })}
            </div>
          ) : question.kind === "multi" ? (
            /*
              보기 중 여럿. 고른 것들을 " · " 로 이어 한 칸에 담는다.

              traits 를 못 쓴다. 그쪽은 미래 특성 다섯 개에 고정돼 있고 답이 answers 가
              아니라 artifacts.traits 로 따로 간다 — 차시마다 다른 보기를 줄 수가 없다.

              하나만 고르게 하면 "이것도 저것도 나 같은데" 에서 학생이 멈춘다. 감정은
              원래 섞여 있어서, 섞어서 고르는 것이 오히려 정확한 답이다.
            */
            (() => {
              const picked = (value.answers[question.key] ?? "")
                .split(" · ")
                .map((s) => s.trim())
                .filter(Boolean);
              return (
                <div className="flex flex-wrap gap-2" id={`ws-${question.key}`}>
                  {(question.choices ?? []).map((choice) => {
                    const on = picked.includes(choice);
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => {
                          // 고른 차례가 아니라 **보기 차례**로 담는다. 답이 늘 같은 순서로 읽힌다
                          const next = (question.choices ?? []).filter((c) =>
                            c === choice ? !on : picked.includes(c),
                          );
                          setAnswer(question.key, next.join(" · "));
                        }}
                        aria-pressed={on}
                        disabled={disabled}
                        className={`pill t-body ${on ? "pill-primary" : "pill-secondary"}`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              );
            })()
          ) : question.kind === "and_quiz" ? (
            /* '그리고(and)' 진리표 — 조건1·조건2·전체를 드롭다운으로 고르고 즉시 채점(30차) */
            <AndQuiz
              cond1={question.andQuiz?.cond1 ?? ""}
              cond2={question.andQuiz?.cond2 ?? ""}
              cond1True={question.andQuiz?.cond1True ?? false}
              cond2True={question.andQuiz?.cond2True ?? false}
              imageUrl={question.andQuiz?.imageUrl}
              imageAlt={question.andQuiz?.imageAlt}
              value={value.answers[question.key] ?? ""}
              onChange={(raw) => setAnswer(question.key, raw)}
              disabled={disabled}
            />
          ) : question.kind === "choice" ? (
            /*
              보기 중 하나. 고른 문구가 그대로 답이 된다.
              보기 안에 판단 근거가 들어 있어서(types.ts 의 choices 참조) 고르는 순간
              이유를 함께 고르게 된다 — 그래서 짧은 라벨로 줄이지 않는다.

              confirmLock 이면 「확정」을 눌러 선택을 잠근다 (11차시 사례 고르기). 잠금은
              동반 키(`${key}__locked`)에 "1" 로 저장돼 새로고침에도 유지된다. 답 자체
              (question.key)는 고른 라벨 그대로라 case_story·submit·Grill 이 읽는 값은
              안 바뀐다 — 잠금은 UI·영속 플래그일 뿐이다. confirmLock 이 없으면(다른 차시)
              아래 확정 단추가 아예 안 그려지고 보기는 자유롭게 바꿀 수 있다 — 지금 그대로다.
            */
            (() => {
              const chosen = value.answers[question.key] ?? "";
              const lockKey = `${question.key}__locked`;
              const locked =
                question.confirmLock === true && (value.answers[lockKey] ?? "") === "1";
              /*
                보기를 다른 문항의 답에 따라 바꾸는 문항(choicesBySource)이면, 그 소스 칸의 답
                (고른 상황 라벨)으로 보기를 고른다. 소스를 아직 안 골랐으면 보기 대신 안내만 뜬다
                (마음 톡톡 6회기 갈등 입장 고르기).
              */
              const dyn = question.choicesBySource;
              const dynSource = dyn ? (value.answers[dyn.sourceKey] ?? "").trim() : "";
              const effectiveChoices = dyn
                ? dynSource
                  ? dyn.optionsByMatch[dynSource] ?? []
                  : []
                : question.choices ?? [];
              return (
                <div className="flex flex-col gap-2" id={`ws-${question.key}`}>
                  {dyn && !dynSource && (
                    <p className="t-note">
                      먼저 위에서 상황을 하나 골라 주세요. 그러면 그 상황의 입장이 여기에 나와요.
                    </p>
                  )}
                  {effectiveChoices.map((choice) => {
                    const on = chosen === choice;
                    // 잠기면 고른 것만 남기고 나머지 보기는 감춘다
                    if (locked && !on) return null;
                    return (
                      <button
                        key={choice}
                        type="button"
                        // 누른 것을 다시 누르면 풀린다. 잘못 눌러 놓고 못 바꾸면 답답하다
                        // (잠긴 뒤에는 아래 「다른 사례로 바꾸기」로 풀고 다시 고른다)
                        onClick={() => setAnswer(question.key, on ? "" : choice)}
                        aria-pressed={on}
                        disabled={disabled || locked}
                        className={`rounded-lg border-2 px-4 py-3 text-left t-body-sm transition active:scale-[0.99] disabled:opacity-60 ${
                          on ? "border-ink bg-ink text-canvas" : "border-line bg-canvas"
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}

                  {question.confirmLock &&
                    (locked ? (
                      <>
                        <p className="t-note">이 사례로 확정했어요 ✓</p>
                        {/* 잘못 골랐으면 학생이 스스로 풀어 다시 고를 수 있다. 풀면
                            아래 칸이 잠시 잠겼다가, 새 사례를 다시 확정하면 열린다. */}
                        <button
                          type="button"
                          onClick={() => setAnswer(lockKey, "")}
                          disabled={disabled}
                          className="pill pill-secondary t-body-sm self-start disabled:opacity-35"
                        >
                          다른 사례로 바꾸기
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setAnswer(lockKey, "1")}
                          disabled={disabled || !chosen}
                          className="pill pill-primary t-body-sm self-start disabled:opacity-35"
                        >
                          이 사례로 확정
                        </button>
                        <p className="t-note">
                          사례를 확정해야 아래 ①~④ 칸이 열립니다.
                        </p>
                      </>
                    ))}
                </div>
              );
            })()
          ) : question.kind === "scale_result" ? (
            /*
              척도 문항 자동 채점 결과. 학생의 현재 답에서 실시간 계산해 보여준다.
              입력칸이 아니라 계산 결과라 답을 저장하지 않는다 — 계산은 이 화면에서만
              돌고, 친구에게 안 나간다 (scale-score.ts).
            */
            (() => {
              const result = question.scale
                ? computeScaleResult(value.answers, question.scale)
                : null;
              if (!result) return null;
              if (result.score === null) {
                return (
                  <div className="flex flex-col gap-1 rounded-lg border-2 border-ink bg-surface px-4 py-4">
                    <p className="t-headline">
                      현재 총점 {result.running} / {result.max}점
                    </p>
                    <p className="t-body-sm">
                      아직 {result.answered}/{result.total} 응답했어요. {result.total}문항을 다 고르면
                      아래에 결과 구간이 나옵니다.
                    </p>
                  </div>
                );
              }
              return (
                <div className="flex flex-col gap-2 rounded-lg border-2 border-ink bg-surface px-4 py-4">
                  <p className="t-headline">
                    총점 {result.score} / {result.max}점
                  </p>
                  {result.band && (
                    <>
                      <p className="t-subhead">{result.band.label}</p>
                      <p className="t-body-sm whitespace-pre-line">{result.band.desc}</p>
                    </>
                  )}
                </div>
              );
            })()
          ) : question.kind === "long" ? (
            <>
              <textarea
                id={`ws-${question.key}`}
                value={value.answers[question.key] ?? ""}
                onChange={(event) => setAnswer(question.key, event.target.value)}
                rows={3}
                maxLength={question.maxLength || 500}
                disabled={disabled}
                className="field disabled:opacity-60"
                placeholder="여기에 적어 주세요"
                {...pasteBlockProps(!!question.noPaste)}
              />
              {blocked?.key === question.key && (
                <p className="rounded-md bg-pink px-3 py-2 t-body-sm">{blocked.message} (아직 저장 안 됐어요)</p>
              )}
              {question.noPaste && (
                <span className="t-caption self-start text-muted">
                  직접 입력하는 활동이에요 — 붙여넣기는 꺼져 있어요.
                </span>
              )}
            </>
          ) : (
            <>
              <input
                id={`ws-${question.key}`}
                value={value.answers[question.key] ?? ""}
                onChange={(event) => setAnswer(question.key, event.target.value)}
                maxLength={question.maxLength || 200}
                disabled={disabled}
                className="field disabled:opacity-60"
                placeholder="여기에 적어 주세요"
                {...pasteBlockProps(!!question.noPaste)}
              />
              {blocked?.key === question.key && (
                <p className="rounded-md bg-pink px-3 py-2 t-body-sm">{blocked.message} (아직 저장 안 됐어요)</p>
              )}
              {question.noPaste && (
                <span className="t-caption self-start text-muted">
                  직접 입력하는 활동이에요 — 붙여넣기는 꺼져 있어요.
                </span>
              )}
              {question.maxLength > 0 && question.maxLength <= 80 && (
                <span className="t-caption self-end">
                  {(value.answers[question.key] ?? "").length} / {question.maxLength}자
                </span>
              )}
            </>
          )}

          {/*
            앞 답을 고쳤는데 이 칸은 학생이 손봐 둔 경우.

            손본 것을 말없이 덮으면 안 되고, 그렇다고 옛 내용인 채로 두면 고친 것이
            결과물에 반영이 안 된다. 그래서 알려만 주고 고를 수 있게 한다.
            손대지 않은 칸은 저절로 갱신되므로 여기까지 오지 않는다.
          */}
          {canRefresh(question) && (
            <div className="flex flex-col gap-2 rounded-lg bg-cream px-4 py-3">
              <p className="t-body-sm">
                앞에서 고친 내용이 이 칸에는 아직 안 들어갔어요. 직접 고친 글이라 그대로
                두었습니다.
              </p>
              <button
                type="button"
                onClick={() => refreshPrefill(question)}
                disabled={disabled}
                className="pill pill-secondary t-body-sm self-start"
              >
                앞 답으로 다시 만들기
              </button>
            </div>
          )}

          {/*
            다른 곳에 붙여 넣을 값이면 복사 단추를 준다. 긁어서 복사하는 것은 태블릿에서
            잘 안 된다 — 손가락으로 끝을 맞추다 글자가 지워지기도 한다.
          */}
          {question.copyable && (
            <button
              type="button"
              onClick={() =>
                void copy(question.key, value.answers[question.key] ?? "", `ws-${question.key}`)
              }
              disabled={disabled || !(value.answers[question.key] ?? "").trim()}
              className="pill pill-secondary t-body-sm self-start disabled:opacity-35"
            >
              {copied === question.key
                ? "복사됐어요"
                : copied === `${question.key}__manual`
                  ? "글자를 골라 뒀어요 — Ctrl+C 를 누르세요"
                  : "복사하기"}
            </button>
          )}
        </div>
          );
        })}

      {/*
        출처 두 칸은 고정이다. 수행평가1이 "출처 밝히기 태도"를 평가하므로,
        쓸 자리가 없어서 못 썼다는 상황을 만들지 않는다 (PRD 7).

        단계를 쪼개 쓰는 차시에서는 마지막 단계에만 붙인다 — 문제 정의 칸 아래에도
        "어디에서 찾아봤나요" 가 나오면 매 단계 같은 상자를 지나야 한다.
      */}
      <div
        className="flex flex-col gap-3 rounded-lg border border-line p-4"
        hidden={hideSubmit || hideSources}
      >
        <h3 className="t-subhead">어디에서 찾아봤나요?</h3>
        <p className="t-note">안 찾아봤으면 비워 둬도 됩니다. 찾아봤으면 꼭 적어 주세요.</p>

        <label className="flex flex-col gap-1">
          <span className="t-body-sm">인터넷에서 찾은 곳</span>
          <input
            value={value.sources.site}
            onChange={(event) =>
              onChange({ ...value, sources: { ...value.sources, site: event.target.value } })
            }
            maxLength={300}
            disabled={disabled || gateLocked}
            placeholder={sourceHints.site}
            className="field disabled:opacity-60"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="t-body-sm">AI에게 물어봤다면</span>
          <input
            value={value.sources.ai}
            onChange={(event) =>
              onChange({ ...value, sources: { ...value.sources, ai: event.target.value } })
            }
            maxLength={300}
            disabled={disabled || gateLocked}
            placeholder={sourceHints.ai}
            className="field disabled:opacity-60"
          />
        </label>
      </div>

      {/*
        내는 단추는 여기 하나뿐이다 — 출처까지 다 쓴 뒤에 온다.

        출처는 수행평가1의 평가 항목이라(PRD 7) 내기 전에 지나야 하는 칸이다. 제출
        단추가 그 위에 있으면 출처를 안 쓰고 내는 것이 자연스러운 순서가 된다.
      */}
      {submitQuestion && !hideSubmit && (
        <div id={`q-${submitQuestion.key}`} className="flex flex-col gap-2">
          {/*
            label 이 아니라 p 다. 이 아래는 입력칸이 아니라 단추라, label 로 두면
            눌렀을 때 엉뚱한 곳에 커서가 가고 읽어 주는 프로그램에는 "답이 없는
            입력칸" 으로 들린다 (위 note 와 같은 이유).
          */}
          <p className="block bg-cream t-subhead">
            {named(submitQuestion.label, studentName, studentId)}
          </p>
          <SubmitPanel
            question={submitQuestion}
            selfCheck={value.answers.news_check2 ?? ""}
            templateChoice={value.answers.news_template ?? ""}
            /*
              지면 재료. 저장을 기다리지 않고 지금 화면의 값을 그대로 넘긴다 —
              최종 제출 직후에 뜨는 것이라 방금 고친 문장이 반영돼야 한다.
            */
            paper={{
              title: value.answers.news_title ?? "",
              scene: value.answers.news_scene ?? "",
              change: value.answers.news_change ?? "",
              real: value.answers.news_real ?? "",
              interview: named(value.answers.news_interview ?? "", studentName),
              caption: value.answers.news_caption ?? "",
              strokes,
              texts,
              // 임시 번호로 들어온 참가자는 이름이 없다. 그때는 서명 줄을 뺀다
              reporter: studentName.trim(),
            }}
            onJump={jumpToField}
            onFeedback={onFeedback}
            disabled={disabled}
          />
        </div>
      )}

      <span className="t-caption" aria-live="polite">
        {state === "saving" && "저장 중…"}
        {state === "saved" && "자동 저장됨"}
        {state === "idle" && "쓰는 동안 자동으로 저장돼요"}
      </span>

      {submitError && <p className="rounded-md bg-pink px-4 py-3 t-body-sm">{submitError}</p>}

      {/*
        수행평가 차시에서는 이 단추를 안 띄운다.

        제출 칸이 이미 1차·2차·최종을 나눠 받고 있다. 그 옆에 "다 했어요" 가 하나 더
        있으면 어느 것이 진짜 제출인지 알 수 없고, 이쪽은 눌러도 검토 대기 줄에 서지
        않는다 — 낸 줄 알고 기다리게 된다.
      */}
      {!hideSubmit && !submitQuestion && (
        <>
          <button
            type="button"
            onClick={() => void onSubmit()}
            disabled={disabled}
            className="pill pill-primary pill-block"
          >
            {/*
              그림은 그리는 순간 이미 갤러리에 올라간다. 이 버튼은 "다 했어요" 표시라,
              문구도 그렇게 바꾼다 — 누르지 않으면 안 보인다고 오해하면 조급해진다.
            */}
            {submitted ? "다시 냈어요" : "다 했어요 - 선생님께 알리기"}
          </button>

          {submitted && (
            <p className="t-body-sm text-center">
              선생님께 알렸어요. 수업이 끝나기 전까지는 계속 고칠 수 있습니다.
            </p>
          )}
        </>
      )}
    </section>
  );
}

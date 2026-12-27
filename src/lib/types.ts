/**
 * 도메인 타입. PRD 5.1 데이터 모델을 따른다.
 *
 * 원칙: 이름은 students 컬렉션에만 둔다. 활동 기록(attendance/moodEntries/reflections)에는
 * 학번만 저장하고, 화면에 보여줄 때만 조인한다.
 */

import type { CheckItem } from "./article-check";
import type { PollItem } from "./class-poll";
import type { ScaleConfig } from "./scale-score";

/**
 * 1학년 반 번호.
 *
 * 정보과는 1~4반만 가르치는데, 선택과목은 학년 전체에서 학생이 모인다 —
 * 「인간과 인공지능」 화요일 1기 22명은 5·6·7·8반에서 왔다. 학번 앞자리가 5~8이면
 * 지금까지는 파싱 단계에서 통째로 거부됐다. 로그인 자체가 안 됐다는 뜻이다.
 *
 * 8까지 넓힌다. 정보과 화면은 아래 CLASS_NUMBERS 를 쓰므로 그대로 1~4반만 돈다.
 */
export type ClassNo = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/**
 * 정보과가 가르치는 반. 반 고르는 화면·집계는 이 목록을 쓴다.
 *
 * 선택과목 학생의 반(5~8)이 정보과 대시보드의 반 목록에 섞여 들어오면, 있지도 않은
 * 수업의 반이 화면에 뜬다.
 */
export const CLASS_NUMBERS: readonly ClassNo[] = [1, 2, 3, 4];

/** 세션 상태. 스냅샷 수정은 scheduled 상태에서만 허용된다 (PRD 5.1). */
export type SessionStatus = "scheduled" | "active" | "ended";

/**
 * 수업 진행 단계. 학생 화면은 교사가 정한 단계 하나만 보여준다.
 *
 * 중1은 화면당 할 일이 하나여야 하고(PRD 1), 30명이 제각각 다른 화면에 가 있으면
 * 교사가 수업을 끌고 갈 수 없다. 그래서 학생에게 이동 권한을 주지 않는다.
 */
export type LessonPhase =
  | "waiting"
  | "mood"
  /*
   * 「디지털 마음 톡톡」이 기분 체크와 영상 사이에 쓰는 두 칸.
   *
   * 낱말을 배우기 **전에** 한 번 고르고, 퀴즈로 낱말을 익힌 뒤 **다시** 고른다.
   * 그 사이의 차이가 곧 오늘 배운 것이라, 두 번째 체크인은 활동이지 중복이 아니다.
   */
  | "wordquiz"
  | "recheck"
  | "quiz"
  | "progress"
  | "assessment"
  | "video"
  /*
   * 아래 넷은 선택과목 「인간과 인공지능」이 쓴다.
   *
   * 정보과 차시는 이 단계에 내용을 넣지 않으므로 교사 버튼에서 저절로 빠진다
   * (available 판정 참조). 기존 단계는 하나도 건드리지 않았다.
   */
  | "problem"
  | "mvp"
  | "build"
  | "grill"
  /*
   * 「디지털 마음 톡톡」(자유학기 주제선택)이 쓴다.
   *
   * 학생이 쓴 경험 글을 AI가 읽고 감정을 추측해 주면, 학생이 그 추측과 자기 마음을
   * 견줘 보는 단계다. 다른 과목 차시는 이 단계에 문항을 넣지 않으므로 교사 버튼에서
   * 저절로 빠진다 (available 판정 참조).
   */
  | "emotion"
  | "draw"
  | "worksheet"
  | "gallery"
  | "reflection"
  /*
   * 회고 뒤에 오는 활동. 앞의 것은 활동지 단계, 뒤의 것은 그림판을 여는 단계다
   * (LESSON_PHASES 참조).
   */
  | "wrapmap"
  /*
   * 돌아보기를 묶음마다 한 단계로 나눌 때 wrapmap 다음에 쓰는 칸 (정보 43차, 12/24 교사).
   * activity.portfolioSteps 에 적은 차시에서만 교사 단추에 뜬다.
   */
  | "wrapmap2"
  | "wrapmap3"
  | "wrapmap4"
  | "wrapmap5"
  | "wrapmap6"
  | "wrapmap7"
  | "wrapmap8"
  | "wrapmap9"
  | "wrapmap10"
  /*
   * 「디지털 마음 톡톡」 8회기(마지막)의 '마음일기' 단계.
   *
   * 학기 내내 고른 마음 체크인(mood)을 모아 계산·시각화해 보여 주는 리포트다 — 본인만 본다.
   * 기분 분석을 포트폴리오(지난 8주 돌아보기)에서 떼어 이리로 옮겼다. moodReport 를 켠
   * 차시에서만 교사 버튼에 뜬다 (availablePhase 참조).
   */
  | "mooddiary"
  | "wrapheal"
  | "done";

/**
 * 교사 화면에 버튼이 이 순서로 나열된다. 실제 수업이 지나가는 순서에 가깝게 둔다.
 *  · 2차시: waiting → mood → quiz → video → draw → reflection → done
 *  · 3차시: waiting → mood → draw → worksheet → gallery → reflection → done
 * 차시마다 쓰지 않는 단계는 그냥 건너뛴다.
 */
/**
 * 단계 순서 — 대시보드의 버튼 차례이자 "이전·다음 단계"가 따라가는 길이다.
 *
 * 진도·평가 안내가 퀴즈보다 앞이다. 둘 다 있는 수업은 1·2차시 합본처럼 오리엔테이션을
 * 겸하는 경우인데, 그때는 학기 안내를 먼저 하고 활동으로 들어가는 편이 자연스럽다.
 * 안내를 뒤로 미루면 활동이 끊기고, 남은 시간에 밀려 안내를 아예 못 하기도 한다.
 *
 * 진도·평가가 비어 있는 차시(2·3차시)에서는 그 둘이 버튼에서 빠지므로,
 * 기분 다음이 곧 퀴즈다 — 순서를 바꿔도 그 수업들의 흐름은 그대로다.
 */
export const LESSON_PHASES: readonly LessonPhase[] = [
  "waiting",
  "mood",
  /*
   * 기분 체크 바로 뒤. 낱말 퀴즈 → 다시 기분 체크 순서를 여기서 못 박는다.
   *
   * 다른 칸을 빌려 쓸 수가 없었다. 기분과 영상 사이에 있는 칸(진도 안내·평가 안내·
   * 퀴즈)은 전부 활동지 문항을 못 띄우고, 활동지를 띄울 수 있는 칸(만들기·검토)은
   * 「인간과 인공지능」이 쓰는 순서가 있어 앞으로 옮길 수 없다.
   */
  "wordquiz",
  "recheck",
  "progress",
  "assessment",
  "quiz",
  "video",
  /*
   * 선택과목 단계는 "만들어 보고 나서 검토한다" 는 순서로 둔다.
   * 검토(grill)를 만들기(build) 앞에 두면 학생은 상상으로 답한다. 뒤에 두면 눈앞의
   * 결과를 보며 답한다 — 이 수업 설계의 핵심이라 순서를 지킨다.
   */
  "problem",
  "mvp",
  "build",
  "grill",
  "draw",
  "worksheet",
  /*
   * 감정 렌즈는 **활동지 뒤**다. 학생이 자기 경험 글을 먼저 쓴 다음에 AI에게 보여준다.
   *
   * 앞에 두면 AI가 던진 낱말을 그대로 베껴 쓰게 되고, "정답은 나에게 있다" 는 이 수업의
   * 결론이 뒤집힌다. 순서가 곧 설계라서 목록 자리로 못 박아 둔다 — 되돌아가기 목록도
   * 이 순서를 따르므로, 앞에 두면 학생이 글을 쓰기 전에 렌즈로 건너뛸 수 있게 된다.
   */
  /*
   * 서로 보기는 감정 렌즈보다 **앞**이다.
   *
   * 마음 톡톡은 감정 낱말을 쓴 직후에 같은 감정을 고른 친구를 찾아 읽는다 —
   * "나만 그런 게 아니구나" 를 먼저 겪고 나서 AI에게 물으러 간다. 뒤에 두면
   * 그 순서가 뒤집힌다.
   *
   * 그리기 차시(정보과 3차시)는 감정 단계를 안 써서 draw → worksheet → gallery
   * 순서가 그대로다.
   */
  "gallery",
  "emotion",
  "reflection",
  /*
   * 마무리 뒤에 오는 활동.
   *
   * 회고를 하고 나서도 남는 시간이 있고, 거기에 얹는 활동이 있다 — 마음 톡톡 3회기의
   * 감정 조절하기가 그렇다. 여기 두기 전에는 앞쪽 빈 칸을 빌려 쓰고 교사가 순서를
   * 거슬러 눌렀는데, 그러면 단추 줄과 학생의 되돌아가기 목록이 실제 수업 차례와
   * 다르게 읽힌다.
   *
   * 둘로 나눈 이유: 앞의 것은 글만 쓰는 활동지 단계고, 뒤의 것은 그림판을 여는
   * 단계다. 그림판은 활동지·감상과 한 묶음이라 따로 열어야 한다.
   */
  "wrapmap",
  "wrapmap2",
  "wrapmap3",
  "wrapmap4",
  "wrapmap5",
  "wrapmap6",
  "wrapmap7",
  "wrapmap8",
  "wrapmap9",
  "wrapmap10",
  // 포트폴리오(돌아보기) 바로 뒤, 전체 후기(reflection) 앞. 마음 체크인 리포트를 본다.
  "mooddiary",
  "wrapheal",
  "done",
];

export const PHASE_LABELS: Record<LessonPhase, string> = {
  waiting: "대기",
  mood: "기분",
  wordquiz: "감정 낱말 퀴즈",
  recheck: "기분 다시 고르기",
  quiz: "타임머신 퀴즈",
  progress: "진도 안내",
  assessment: "평가 안내",
  video: "영상 시청",
  problem: "문제 정의",
  /*
   * "MVP 기획" 이라고 쓰지 않는다. 중1이 모르는 말이다.
   *
   * 뜻을 그대로 옮기면 "꼭 필요한 것만" 이다. 다음 단계가 "만들기" 라서
   * "제일 작게 만들기" 로는 두 단추가 헷갈린다.
   */
  mvp: "꼭 필요한 것만",
  build: "만들기",
  grill: "AI 검토",
  emotion: "AI 감정 렌즈",
  draw: "그리기",
  worksheet: "활동지",
  gallery: "작품 감상",
  reflection: "성찰",
  wrapmap: "마무리 활동",
  wrapmap2: "돌아보기 2",
  wrapmap3: "돌아보기 3",
  wrapmap4: "돌아보기 4",
  wrapmap5: "돌아보기 5",
  wrapmap6: "돌아보기 6",
  wrapmap7: "돌아보기 7",
  wrapmap8: "돌아보기 8",
  wrapmap9: "돌아보기 9",
  wrapmap10: "돌아보기 10",
  mooddiary: "마음일기",
  wrapheal: "마무리 그리기",
  done: "마침",
};

/** 진도 안내처럼 나란히 놓고 비교하는 내용 — 카드 한 장 */
export interface ContentCard {
  /** "5단원" 처럼 앞에 붙는 꼬리표 */
  badge: string;
  title: string;
  /** "8~9월" 같은 부가 정보 */
  note: string;
  lines: string[];
}

/** 수행평가처럼 여러 개를 번갈아 보여줘야 하는 내용 — 탭 하나 */
export interface ContentTab {
  label: string;
  subtitle: string;
  note: string;
  /** 표로 보여줄 [항목, 내용] 쌍 */
  rows: { label: string; value: string }[];
  /** 꼭 기억해야 할 것 — 눈에 띄게 따로 뺀다 */
  highlights: string[];
  /**
   * 탭 안에 함께 띄우는 읽기용 그림 (public 기준 절대경로).
   *
   * 10차시 저작권 복습 탭이 CC 라이선스 6종 배지(/ccl-licenses.svg)를 텍스트와 함께
   * 보여준다. 배경이 고정된(흰) 이미지라 라이트·다크 어디서나 보인다. rows·highlights
   * 아래에 그려서 "무엇을 허락·금지하는지" 설명 옆에 마크가 붙는다.
   */
  imageUrl?: string;
  imageAlt?: string;
}

/**
 * 한 단계에서 학생에게 보여줄 것.
 *
 * 긴 문단은 중1이 한눈에 읽지 못한다. cards·tabs 가 있으면 그것으로 그리고,
 * 없을 때만 body 를 그대로 보여준다. url 이 있으면 화면에 임베드한다.
 */
export interface PhaseContent {
  heading: string;
  body: string;
  url: string;
  cards?: ContentCard[];
  tabs?: ContentTab[];
  /**
   * 새 창으로 열 것인가.
   *
   * 카메라·마이크를 쓰는 사이트는 iframe 안에서 권한이 막힌다 — 태블릿에서는 아예
   * 안 되는 경우가 많아, 학생 절반이 검은 화면 앞에서 손을 든다.
   */
  openInNewTab?: boolean;
  /** 대기 화면 "link:" 카드의 단추 글자 (없으면 「파이썬 타자 도우미 열기」) - 1-3 자유학기제 만족도 조사(2026-11-27) */
  linkLabel?: string;
  /**
   * 대기 "link:" 카드 위에 눈에 띄게 띄우는 링크 카드들 (새 탭). 1-1 38차 설문조사(2026-12-11).
   * 마음 체크인을 마친 뒤의 대기 화면에만 보인다(대기 카드와 같은 자리).
   */
  topLinks?: { heading: string; body?: string; label: string; url: string }[];
}

export function emptyPhaseContent(): PhaseContent {
  return { heading: "", body: "", url: "" };
}

// ------------------------------------------------- 타임머신 퀴즈 (2차시)

/**
 * 디지털 특성 5개. 퀴즈 정답을 공개할 때 스티커로 붙어 누적된다.
 *
 * 특성을 따로 설명하는 시간을 두지 않는 것이 이 수업의 설계다. 퀴즈 네 문항을 지나면
 * 다섯 특성이 화면에 다 남아 있고, 그 상태가 곧 정리 화면이 된다.
 */
export const TRAITS = ["보안성", "정보화", "가속화", "연결성", "개인화"] as const;
export type Trait = (typeof TRAITS)[number];

export function isTrait(value: string): value is Trait {
  return (TRAITS as readonly string[]).includes(value);
}

/**
 * 정답을 공개할 때 함께 띄우는 자료.
 *
 * 말로만 "옛날엔 삐삐로 연락했다"고 하면 중1에게는 아무 그림도 안 그려진다.
 * 실물을 한 번 보여주는 쪽이 설명 세 문장보다 낫다.
 *
 * 사진은 학생 태블릿과 전자칠판 양쪽에 뜨고, **영상은 전자칠판에만** 뜬다.
 * 영상을 태블릿에 내려보내면 30명이 각자 다른 지점을 보게 된다 (PRD 3.2).
 */
export interface QuizMedia {
  kind: "image" | "video";
  url: string;
  /** 화면에 함께 적을 한 줄 설명 */
  caption: string;
  /** 출처·라이선스 표기. 남의 사진을 쓰면 밝히는 것이 수업에서 가르치는 태도와 같다 */
  credit: string;
}

export interface QuizQuestion {
  /** "1996년, 처음 가는 곳은 어떻게 찾아갔을까?" */
  prompt: string;
  /** 선지 3개 */
  choices: string[];
  answerIndex: number;
  /** 정답 공개 때 함께 보여줄 "지금은 이렇다" */
  nowText: string;
  /** 이 문항이 가르치는 특성 태그 */
  stickers: Trait[];
  /** 정답 공개 때 함께 띄울 사진·영상 */
  media?: QuizMedia;
  /**
   * media 를 정답 공개 전(투표하는 동안)에도 보여준다.
   *
   * 마음 톡톡 5회기 토끼/오리처럼 "그림을 보며 투표"하는 문항에 켠다. 이미지는 선지 위에
   * 크게 뜬다. 영상(kind: "video")은 이 값과 무관하게 여전히 전자칠판에서만 재생한다.
   */
  mediaWhileVoting?: boolean;
  /**
   * 답하는 방식. 안 주면 "choice"(객관식).
   *
   * "text" 는 단답형 — 학생이 선지 대신 글칸(answerFields)에 직접 적는다. 마음 톡톡
   * 5회기 노래 퀴즈처럼 "가수·제목"을 맞히는 문항에 쓴다. 채점은 하지 않는다(자기 채점):
   * 교사가 정답을 공개하면 nowText 에 적어 둔 정답이 학생 화면에 뜬다.
   */
  answerType?: "choice" | "text";
  /**
   * 교사 화면에서 재생할 음성 파일 주소 (TTS 등). "text" 문항의 노래 듣기용.
   *
   * **학생 태블릿에는 내려보내지 않는다** — 영상(kind:"video")과 같은 이유로, 30명이
   * 각자 다른 지점을 재생하면 수업이 흩어진다. 재생은 교사 퀴즈 패널에서만 한다.
   */
  audioUrl?: string;
  /**
   * 정답 공개 뒤 교사 패널에 뜨는 유튜브 링크 (노래 원곡 듣기용). 교사 전용 —
   * 학생 태블릿엔 안 내려간다. 정답을 맞힌 뒤 원곡을 잠깐 틀어 주는 용도.
   */
  youtubeUrl?: string;
  /**
   * 단답형(answerType:"text") 입력칸. 예) [{key:"artist",label:"가수"},{key:"title",label:"제목"}]
   *
   * 학생이 적은 답은 서버로 보내지 않고 화면에만 남는다(자기 채점). key 는 화면 안에서만 쓴다.
   */
  answerFields?: { key: string; label: string; placeholder?: string }[];
  /**
   * 의견형 문항 — 정답이 없다. 이 문항에서는 "← 정답" 강조를 숨기고, 「정답 공개」 버튼은
   * 「분포 공개」로 바뀌어 눌러도 정답이 아니라 응답 분포를 학생 화면에 보인다.
   *
   * 퀴즈 레벨 hideReveal 은 퀴즈 전체를 의견형으로 막는다. opinion 은 문항 하나씩 켠다:
   * 정답형(노래 단답)과 의견형(토끼/오리·감정 투표)이 한 퀴즈에 섞인 마음 톡톡 5회기가
   * 이 경우다 — 노래 문항만 정답을 공개하고, 투표 문항은 분포만 본다.
   */
  opinion?: boolean;
  /**
   * 이 문항이 뜨는 단계(phase). 안 주면 "quiz"(기존 타임머신 퀴즈 단계).
   *
   * 포털 퀴즈 UI 는 원래 quiz 단계에서만 떴지만, group 을 주면 그 단계에서 그 문항들만
   * 뜬다 — 한 차시에서 노래 맞히기(wordquiz)·감정 추측(grill)·AI 감정분석(emotion)처럼
   * 여러 단계에 각각의 퀴즈를 둘 수 있다. quizIndex 는 글로벌(전체 배열 기준)로 저장돼
   * 집계와 어긋나지 않고, 화면 표시(3/10)와 이전·다음 이동만 그 단계 안으로 좁혀진다.
   */
  group?: LessonPhase;
}

export interface QuizContent {
  questions: QuizQuestion[];
  /**
   * 교사 퀴즈 패널에서 「정답 공개」 버튼을 숨긴다.
   *
   * 의견형 투표 차시(마음 톡톡 5회기 토끼/오리·감정 등)는 정답이 없어, 공개하면
   * answerIndex 로 지정된 한쪽이 "정답"으로 표시돼 학생에게 오해를 준다. 그런 차시는
   * 이 값을 켜 버튼 자체를 숨긴다. 정답이 있는 차시(정보 타임머신 퀴즈)는 그대로 둔다.
   */
  hideReveal?: boolean;
  /**
   * 퀴즈 화면(학생·교사·전자칠판)에 표시할 이름. 안 주면 "타임머신".
   *
   * 정보과 2차시는 "타임머신 퀴즈"가 브랜드라 그대로 두지만, 다른 차시(마음 톡톡 5회기
   * 투표 등)는 "투표" 처럼 바꿔 "타임머신" 문구가 안 나오게 한다.
   */
  label?: string;
}

// --------------------------------------------- 그리기 활동 (2·3차시 공용)

/** 활동지 질문 한 줄. kind 에 따라 입력 방식이 달라진다. */
/** rows 문항이 한 줄에 받는 칸 하나 */
export interface RowColumn {
  key: string;
  label: string;
  placeholder?: string;
  /** 있으면 글칸 대신 이 이모지들 중 하나를 고르게 한다 */
  emojis?: string[];
  /**
   * emojis 중 이 값(예: "기타")을 고르면 그 아래에 직접 입력칸이 뜬다.
   *
   * 보기에 없는 것을 골랐을 때 무엇인지 적을 데가 없던 문제를 푼다(마음 톡톡 8회기 뇌구조
   * 감정-색). 입력한 값은 같은 칸 안에 `기타: <입력값>` 꼴로 함께 저장돼, 교사·포트폴리오
   * 읽기 화면(rowColumns 키로 이어 붙임)에 그대로 보인다. emojis 가 있을 때만 쓰며, 없거나
   * 이 값을 비워 두면 기존 이모지 선택과 완전히 같다 — 다른 rows 활동엔 영향이 없다.
   */
  otherOption?: string;
}

/** cloze 빈칸 하나 (text 의 □ 자리, 왼→오 순서로 하나씩 대응) */
export interface ClozeBlank {
  /** 드롭다운 보기(4개 권장). 있으면 글칸 대신 보기에서 고른다. 없으면 자유 입력 */
  options?: string[];
  /**
   * 정답 — AI 채점에만 쓰는 **서버 전용** 값이다. 학생 화면(student/lesson)으로는 실어 보내지
   * 않는다(그 라우트가 cloze 의 answer 를 떼고 보낸다). 채점 라우트는 세션 문서에서 직접 읽는다.
   */
  answer?: string;
}

/**
 * cloze(빈칸 채우기) 한 줄.
 *
 * `text` 안에 □(U+25A1) 를 넣은 자리마다 입력칸(또는 드롭다운)이 뜬다. 나머지 글자는 그대로
 * 문장으로 보인다. 예: "주인공(플레이어) — □로 움직여 똥을 피한다" → '좌우' 를 받는 빈칸 하나.
 * `blanks` 가 있으면 □ 순서대로 대응한다(드롭다운 보기·정답). 답은 이 줄 key 밑에 빈칸 값
 * 배열로 묶인다(왼→오 순서).
 */
export interface ClozeLine {
  key: string;
  text: string;
  /** text 의 □ 자리마다 하나씩(왼→오). 있으면 보기 드롭다운 + 정답(채점용) */
  blanks?: ClozeBlank[];
  /**
   * 빈칸 순서를 안 따진다 — 고른 보기들의 '묶음'이 정답 묶음과 같으면 맞다(각각 한 번씩).
   * 충돌처럼 "똥이 주인공에게 / 주인공이 똥에게" 둘 다 맞게 볼 때 쓴다. (채점은 서버)
   */
  orderless?: boolean;
}

/**
 * 개인정보 침해를 한 장면씩 겪어 보는 체험 (9차시의 scam_sim).
 *
 * ## 왜 가짜 로그인 화면을 만들지 않는가
 *
 * 진짜처럼 보이는 로그인 창을 만들어 비밀번호를 쳐 보게 하는 방식이 흔하다. 두 가지가
 * 걸린다. 하나는 그렇게 만든 것이 **그대로 쓸 수 있는 피싱 도구**라는 것이고, 다른
 * 하나는 그것이 가르치는 교훈이 "화면만 봐서는 못 알아본다" 라 막다른 길이라는 것이다.
 *
 * 슬라이드가 짚는 것도 화면이 아니라 **주소**다 (슬라이드 11: URL 확인 · https 확인).
 * 그래서 여기서는 주소창을 크게 놓고 그것만 보게 한다. 비밀번호를 받는 칸은 어디에도
 * 없다 — 어떤 글자도 서버로 가지 않는다.
 *
 * ## 세 가지가 서로 다른 것을 가르친다
 *
 *  · compare(피싱)  — 낚여서 **다른 주소**로 갔다. 주소를 보면 알 수 있다
 *  · type(파밍)     — **맞는 주소를 쳤는데도** 가짜다. 주소로는 못 잡고 인증서를 봐야 한다
 *  · message(스미싱) — 문자 속 링크. 누르기 **전에** 보내는 사람과 주소를 봐야 한다
 *
 * 파밍이 가운데 오는 이유가 여기 있다. 피싱에서 "주소를 봐라" 를 배운 직후에, 주소를
 * 제대로 보고도 당하는 것을 겪어야 파밍이 무엇인지 몸으로 남는다.
 */
export interface ScamScene {
  /** info = 겪을 것이 없는 개념 카드 (보이스피싱). 나머지는 겪어 보는 장면 */
  mode: "login" | "compare" | "type" | "message" | "info";
  /** 이 장면이 다루는 것 — "피싱" · "파밍" · "스미싱" */
  title: string;
  /** 학생에게 시키는 것 한 줄. info 모드는 안 쓴다 */
  prompt: string;

  /**
   * 겪어 본 뒤에 교사가 설명할 개념. 정식 정의를 그대로 둔다.
   *
   * 학생이 먼저 당해 보고, 그 다음에 이 정의를 함께 읽는다 — "방금 그게 이거였다".
   * clues 는 이 장면에서 무엇을 봤어야 했나(구체), concept 는 이게 무엇인가(정의)다.
   */
  concept?: string;
  /** 막는 방법 — 수칙 목록. 교사가 짚어 가며 설명한다 */
  rules?: string[];
  /** info 모드에서 붙이는 영상 링크. 하이퍼링크만 건다 */
  videoUrl?: string;
  videoLabel?: string;

  /**
   * login — iframe 으로 띄울 가짜 로그인 화면의 주소.
   *
   * 이 화면은 학생이 친 아이디·비밀번호를 **어디로도 보내지 않는다** (public 의 그 파일
   * 참조). 로그인을 누르면 알림창으로 되돌려 주고, 부모 창에 "당했다" 신호만 보낸다.
   */
  embedUrl?: string;
  /** login — 주소창에 크게 띄울 (가짜) 주소. 학생이 봤어야 할 단서다 */
  shownUrl?: string;

  /** compare — 나란히 놓을 두 곳. 하나만 fake 다 */
  sites?: { url: string; caption: string; fake: boolean }[];

  /** type — 학생이 정확히 쳐야 하는 주소 */
  expect?: string;
  /**
   * type — 맞는 주소를 쳤는데도 실제로 열리는 곳 (파밍).
   *
   * 내 컴퓨터 속 '주소록'(hosts 파일)이 몰래 바뀌면, 맞는 주소를 쳐도 다른 집으로 간다.
   * 그 다른 집을 여기 적는다 — 학생에게 익숙한 곳(학교 홈페이지)일수록 "어? 네이버를
   * 쳤는데?" 가 확실하게 온다.
   */
  redirectUrl?: string;

  /** message — 문자 한 통 */
  sender?: string;
  body?: string;
  linkText?: string;
  /** message — 그 링크가 실제로 데려가는 곳. 눌러야 보인다 */
  linkUrl?: string;

  /** 답을 고른 뒤에 밝히는 것. info 모드는 안 쓴다 */
  answer?: string;
  /** 무엇을 보고 알아챌 수 있었나 — 한 줄씩. info 모드는 안 쓴다 */
  clues?: string[];
}

/**
 * 마스킹 체험의 문장 하나 (9차시의 masking).
 *
 * 조각으로 쪼개 두고 개인정보인 조각에 `hide` 를 찍는다. 학생이 조각을 눌러 가린다.
 *
 * 문장을 통째로 주고 "개인정보를 지우세요" 라고 하면 중1은 이름만 지우고 끝낸다.
 * 조각을 눌러 가리는 방식이면 **모든 조각을 한 번씩 판단하게** 된다 — 학교 이름은?
 * 반과 번호는? 그것이 이 활동에서 실제로 가르치려는 것이다(하나로는 몰라도 합치면 안다).
 */
export interface MaskLine {
  parts: { text: string; hide?: boolean }[];
}

/**
 * 진단평가 문항 하나 (12차 도우미 선발의 diagnostic).
 *
 * 자동 채점이 가능한 두 꼴만 둔다:
 *  · mc   — 객관식. choices 중 answerIndex 가 정답. 출력 예측·오류 찾기·줄 순서(보기로
 *           제시)를 모두 이 꼴로 담는다.
 *  · fill — 한 줄(또는 한 낱말) 채우기. answer 와 정확일치로 채점한다(공백·대소문자 정규화).
 *
 * code 가 있으면 지문 코드로 등폭 표시한다. explain 은 채점 뒤 해설로 보여준다.
 */
export interface DiagnosticItem {
  type: "mc" | "fill";
  prompt: string;
  /** 지문 코드(선택). 등폭으로 보여준다 */
  code?: string;
  /** mc 의 보기 */
  choices?: string[];
  /** mc 의 정답 index */
  answerIndex?: number;
  /** fill 의 정답(정확일치, 공백·대소문자 정규화) */
  answer?: string;
  /** 채점 뒤 해설(선택) */
  explain?: string;
}

export interface WorksheetQuestion {
  /** 답을 저장할 키. artifacts.answers 의 키가 된다 */
  key: string;
  label: string;
  hint: string;
  /**
   * 38차 역할별 단계: 이 문항을 누구에게 보이나. candidate=우리 반 대표 후보만, others=후보가 아닌 학생만.
   * 없으면 모두에게 (지금까지 그대로).
   */
  audience?: "candidate" | "others";
  /** 38차 candidate_gallery 칸: "others" 면 다른 반 대표 후보 게임을 띄운다 (없으면 우리 반) */
  galleryScope?: "others";
  /**
   * text  — 한 줄 입력
   * long  — 여러 줄 입력
   * traits — 특성 5개 중 다중 선택. 이 답만 answers 가 아니라 artifacts.traits 에 저장된다
   */
  /**
   * text   — 한 줄 입력
   * long   — 여러 줄 입력
   * traits — 특성 5개 중 다중 선택. 이 답만 answers 가 아니라 artifacts.traits 에 저장된다
   * choice — 주어진 보기 중 하나. 고른 문구가 그대로 answers 에 들어간다
   * multi  — 주어진 보기 중 **여럿**. 고른 것들을 " · " 로 이어 한 칸에 담는다.
   *          traits 와 다르다 — 보기를 차시가 정하고, 답도 answers 로 들어간다.
   * note      — 입력칸 없이 안내만. 문항이 여럿 이어질 때 묶어 주는 머리글로 쓴다
   * echo      — 앞 단계에서 쓴 답을 읽기 전용으로 다시 보여준다 (echoKeys)
   * rows      — 줄을 늘려 가며 적는 칸 (rowColumns · maxRows). 답은 JSON 배열로
   *             한 칸에 담긴다. 긴 글칸 하나로 받으면 형식을 학생이 지켜야 하고,
   *             흐트러지면 나중에 셀 수가 없다 (rows-field 참조).
   * image     — 사진 한 장. 파일로 고르거나 Ctrl+V 로 붙여넣으면 바로 보인다.
   *             화면에서 줄여 데이터 URL 로 답에 담으므로 **maxLength 가 곧 용량 상한**
   *             이다. Firestore 문서가 1MB 라 넉넉히 잡으면 안 된다 (image-field 참조).
   * ai_review — 단추를 누르면 앞서 쓴 답들을 모아 AI에게 보내고, 아직 안 짚은 것을
   *             질문 2개로 돌려받는다 (reviewFields). AI는 평가·칭찬 없이 질문만 한다.
   * teacher_note — 선생님이 남긴 말을 띄운다. 도착할 때까지만 물어보고 멈춘다.
   *             제출 절차 없이 교사 검토 라운드를 두는 차시가 쓴다 (teacher-note-panel).
   * received_feedback — 지금까지 **내가 받은** 피드백 셋(🤖 AI · 🧑‍🏫 선생님 · 🧑‍🤝‍🧑 친구)을
   *             한 표로 읽기 전용으로 모아 보여준다 (received-feedback-panel). 데이터는
   *             내 활동지 하나에서만 온다 — AI 는 answers["ai_review"], 선생님은
   *             teacherFeedback, 친구는 내 작품에 달린 동료 피드백. **본인 것만** 오고
   *             친구 신원은 안 드러난다. 발표 준비 차시(6차)가 자료를 만들며 참고하게 쓴다.
   * emotion_lens — 앞 칸에 쓴 경험 글(lensSourceKey)을 AI에게 보내고, 감정 추측
   *             2개와 공감 한 줄을 돌려받는다. 맞히는 것이 목적이 아니라 **학생이
   *             그 추측과 자기 마음을 견줘 보게** 하는 것이 목적이다.
   * emotion_quiz — 감정 낱말 퀴즈 (quizItems). 하 → 중 → 상 을 차례로 깨고,
   *             한 단계를 다 맞혀야 다음이 열린다. 틀린 문항만 다시 푼다.
   * mood_recheck — 무드미터 표를 다시 띄워 기분을 한 번 더 고르게 한다. 처음
   *             체크인에서 고른 낱말을 나란히 보여준다 — 그 차이가 배운 것이다.
   * submit    — 수행평가 제출 칸. 1차 → AI 점검 → 2차 → 교사 피드백 → 최종의
   *             세 단계를 이 한 칸에서 지난다 (submitFields).
   */
  kind:
    | "text"
    | "long"
    | "traits"
    | "choice"
    /**
     * and_quiz — '그리고(and)' 진리표 문항(30차). 상황을 조건1 and 조건2 로 주고, 학생이
     * 조건1 참/거짓·조건2 참/거짓·전체(and) 참/거짓을 드롭다운으로 고른다. 전체 정답은
     * cond1True && cond2True 로 정해지고 즉시 채점·해설한다(answers 에 고른 값 JSON 저장).
     * imageUrl/imageSide 로 상황 그림을 우측에 붙인다. (and-quiz · andQuiz 참조)
     */
    | "and_quiz"
    | "multi"
    | "note"
    | "echo"
    | "image"
    | "rows"
    | "ai_review"
    | "teacher_note"
    | "received_feedback"
    | "emotion_lens"
    | "emotion_quiz"
    | "mood_recheck"
    | "scam_sim"
    | "masking"
    /**
     * typing_game — 파이썬 타자 게임 (12차 도우미 선발). 파이썬 키워드·코드 줄을
     * 정확·빠르게 입력하고, 정확도+속도를 0~100 점수로 낸다. 최고점 한 줄만 answers 에
     * 저장한다 — 대시보드 리더보드가 이 값을 읽어 순위에 쓴다 (typing-game 참조).
     */
    | "typing_game"
    /**
     * diagnostic — 진단평가(자동 채점, 12차 도우미 선발). 출력 예측·오류 찾기·순서·빈칸
     * 채우기 문항을 객관식/정확일치로 채점해 0~100 점수를 낸다. 점수 한 줄만 answers 에
     * 저장한다 — 리더보드가 읽는다 (diagnostic-quiz · diagnosticItems 참조).
     */
    | "diagnostic"
    /**
     * scale_result — 척도 문항(choice)들의 답을 실시간으로 합산해 "총점 N/만점" 과
     * 결과 구간을 박스로 보여준다 (scale). 입력칸이 아니라 계산 결과 표시라 답을
     * 저장하지 않는다. 계산은 학생 본인 화면에서만 돈다 (scale-score.ts).
     */
    | "scale_result"
    /**
     * list — 자유서술 여러 칸(반복 입력). 「+ 칸 추가」로 칸을 늘린다 (11차시 대처방안).
     * 처음 minItems 개가 뜨고, maxItems 까지 늘릴 수 있다. 답은 문자열 배열을 JSON 으로
     * 한 칸에 담는다(rows 와 같은 방식). 제출 문턱은 문장 수가 아니라 **채워진 항목 수**로
     * 세므로, submitFields 의 그 칸에 mode:"list" 를 줘 minSentences 를 최소 개수로 쓴다.
     */
    | "list"
    /**
     * case_story — 앞의 choice 문항(storySourceKey)에서 학생이 고른 사례의 **고정 지문**을
     * 펼쳐 보여준다 (11차시). 고른 것 하나만 뜨고, 안 고르면 안내만 뜬다. 지문은 미리
     * 써 둔 것이라(stories) 실시간 AI 생성이 아니다 — 같은 사례를 고르면 모두 같은
     * 이야기를 본다(수행평가 공정성). 입력칸이 아니라 표시라 답을 저장하지 않는다.
     */
    | "case_story"
    /**
     * comfort_bot — 감정 위로 챗봇 (대인관계). 학생이 갈등 상황 하나를 골라
     * (situationSourceKey → situations 의 전문) 그 상황을 학습한 챗봇을 직접 설계하고
     * (designKeys 로 페르소나·말투·물어볼 것·위로/조언 방식을 앞 칸에서 읽어 온다), 자기
     * 챗봇과 대화한다. 대화 transcript 는 answers[key] 에 JSON 으로 저장되고 교사가 열람한다
     * (comfort-bot-panel · /api/student/comfort-bot). 학생 화면에 "이 대화는 선생님이 볼 수
     * 있어요" 를 명확히 띄운다(투명성). 위기 신호는 Gemini 앞에서 멈추고 교사에게 알린다.
     */
    | "comfort_bot"
    /**
     * ai_feedback — 학생이 쓴 답에 AI(Gemini)가 따뜻한 피드백을 준다 (마음 톡톡 6회기 나 전달법·갈등).
     * 버튼을 누르면 feedbackFields 로 지정한 앞 칸의 답을 모아 Gemini 에 보내고, 형식이 잘 갖춰졌으면
     * "잘했어요", 부족하면 어느 부분을 어떻게 고칠지 격려하는 힌트를 받아 온다 — 채점·점수가 아니다.
     * feedbackVariant 로 프롬프트를 고른다("imessage"=나 전달법 3요소 · "conflict"=입장·감정·원하는 것 구분).
     * 학번·이름은 보내지 않는다 — 학생 서술만 넘어가고, 위기 신호는 Gemini 앞에서 멈춘다
     * (ai-feedback-panel · /api/student/ai-feedback · ai-feedback.ts).
     */
    | "ai_feedback"
    /**
     * rules_result — 「우리 학교 상점/벌점 규칙 만들기」의 완성 지면(읽기 전용, 학생·교사 공용).
     * 교사가 「규칙 완성하기」를 1회 누르면 서버가 이 분반 전체 학생의 최종 규칙(rulesSourceKey
     * 칸의 rows)을 Gemini 로 카테고리별로 묶고 중복 정리해 학급 공용 결과(session.rulesResult)에
     * 저장한다. 이 문항은 그 표를 폴링해 보여준다 — 답을 저장하지 않는다(공용 산출물이라 개인
     * answers 가 아니다). 저자 표시 없음, 이름·학번은 Gemini 에 보내지 않는다
     * (rules-result-panel · /api/student/rules-result · /api/teacher/rules-compile).
     */
    | "rules_result"
    /**
     * dilemma_game — 반복 죄수의 딜레마 게임(공동체 활동의 도입 훅). 학생이 컴퓨터(팃포탯)와
     * 약 10라운드 협력/배신을 반복하고, 라운드별 선택·점수·누적을 본다. 점수표는 고정. 결과
     * (라운드별 선택·총점)만 answers 에 JSON 으로 저장한다 — 계산·진행은 클라이언트 컴포넌트
     * 안에서 하고 서버·Gemini 는 쓰지 않는다. 민감 정보 아님 (dilemma-game).
     */
    | "dilemma_game"
    /**
     * streams_solo — STREAMS 보드게임 개인전(공동체 활동). 학생이 한 장씩 뽑아 20칸 보드에
     * 배치하고, 오름차순 구간을 점수표로 채점한다(조커 와일드). 계산·진행은 클라이언트
     * 컴포넌트 안에서(공유 엔진 streams.ts) 하고 서버·Gemini 는 쓰지 않는다. 최고 점수만
     * answers 에 저장한다. 비민감 (streams-solo).
     */
    | "streams_solo"
    /**
     * streams_broadcast — STREAMS 보드게임 **동기화 개인전**(교사 주도). streams_solo 와 달리
     * 교사가 대시보드에서 숫자 한 장을 뽑으면 **전원이 같은 순서의 같은 숫자**를 받는다(공용
     * 셔플 덱). 판·점수는 학생별로 따로다(여전히 개인전) — 공용 덱 + 개인 판. 학생은 받은 숫자를
     * 자기 20칸에 배치하고(놓으면 못 옮김), streamsDrawSeconds(기본 30) 초가 지나면 빈 칸 맨
     * 왼쪽에 자동 배치된다(게임이 멈추지 않게). 20장을 다 뽑으면 solo 처럼 직접 계산·검증하고,
     * 교사가 3→2→1등을 학번·이름·최종 판과 함께 발표한다. 상태는 서버(streamsMatches·
     * streamsBoards)에 있고 학생·교사가 폴링으로 따라온다 — relayGroups 와 같은 아키텍처.
     * answers(감정 글·갤러리)와 분리된 별도 경로라 감정 답이 새지 않는다. Gemini 미사용
     * (streams-broadcast · streams-board-view · /api/student·teacher/streams-broadcast · streams-broadcast.ts).
     */
    | "streams_broadcast"
    /**
     * relay_draw — 릴레이(한 장 이어) 그림 그리기(공동체·협력). 포털 내장 그림판으로 모둠이
     * 한 그림을 학번 순 턴제로 이어 그린다. 외부 사이트 없이 포털 안에서 끝난다. 모둠·턴·이미지는
     * 서버(relayGroups 컬렉션)에 있고 학생은 폴링으로 따라온다. 교사가 모둠 나누기·턴 건너뛰기·
     * 공개를 제어한다. 이미지는 축소 저장(긴 변 ~480px). answers 에 저장하지 않는다(모둠 공용)
     * (relay-panel · relay-canvas · /api/student/relay · /api/teacher/relay · relay.ts).
     */
    | "relay_draw"
    /**
     * class_poll - 반 전체 밸런스 투표(교사 주도). 1차 선택+이유 -> 교사 공개(익명 분포·이유) ->
     * 최종 선택+바꾼/유지한 이유 -> 결과(1차 vs 최종). pollItems 에 정답(answer)이 있으면 집단지성 퀴즈,
     * 협력 보기(coop)가 있으면 윈윈 게임 점수. 상태는 classPolls 컬렉션, answers 에 저장하지 않는다
     * (class-poll · class-poll-store · /api/student·teacher/class-poll).
     */
    | "class_poll"
    /**
     * cloze — 빈칸 채우기. 문장을 쭉 보여주되 정해진 낱말 자리만 네모 입력칸으로 비운다
     * (17차 구성요소 분석: "주인공 — □로 움직여 똥을 피한다"). 한 문항에 여러 줄을 담고,
     * 각 줄에 빈칸이 하나 이상 있을 수 있다. 답은 줄key→빈칸 값 배열로 묶어 answers[key] 에
     * JSON 으로 한 칸에 저장한다(rows·list 와 같은 방식). 자동 채점은 없다 (cloze-field · clozeLines).
     */
    | "cloze"
    /**
     * vibe_code — 바이브 코딩 (22차 복습+바이브 코딩). 학생이 '완성 게임(vibeBaseCode)에 기능 하나
     * 추가'를 프롬프트로 요청하면 서버가 Gemini 를 불러 전체 실행 가능한 파이썬 turtle 코드 + 쉬운
     * 설명을 돌려준다. 프롬프트·AI 답은 answers[key] 에 JSON(VibeCodeLog)으로 저장되고 교사만 열람한다
     * (api/teacher/vibe-code + requireTeacher). 학번·이름은 Gemini 로 안 보낸다. 화면에 "선생님이 볼 수
     * 있어요" 를 띄운다 (vibe-code-panel · /api/student/vibe-code · vibe-code.ts).
     */
    | "vibe_code"
    /**
     * led_animator — 포털 LED 애니메이터 (24차 나만의 LED 애니메이션). 5x5 격자를 클릭으로 그려
     * 프레임을 쌓고(각 프레임 뒤 지연 ms), '코드 생성' 으로 MakeCode Python 전체 코드(def on_forever
     * + basic.show_leds/pause + basic.forever)를 뽑아 복사한다. 순수 클라이언트(서버·AI 없음). 주제·
     * 프레임은 answers[key] 에 JSON({theme, frames:[{on:boolean[25], delay}]})으로 저장돼 지속되고
     * 교사가 활동지로 열람한다. 갤러리 노출은 안 한다(비공개) (led-animator).
     */
    | "led_animator"
    /**
     * dice_builder — 포털 주사위 코드 조립기 (26차 주사위 게임). led_animator 의 확장이다. 학생이
     * 주사위 눈 1~6을 5×5 격자에 **자유로** 그리고(옆에 표준 '기준 눈' 참고 이미지, 일치검사·잠금 없음),
     * 각 숫자에 어떤 눈을 보여줄지 **드롭다운으로 분기(if/elif/else)를 조립**한다. '코드 생성' 을 누르면
     * 흔들기 이벤트 + randint(1,6) + 조립된 if/elif/else + 각 분기 show_leds 가 든 MakeCode Python 전체
     * 코드를 뽑는다. 순수 클라이언트(서버·AI 없음). 격자·분기 매핑은 answers[key] 에 JSON 으로 저장돼
     * 지속되고 교사가 활동지로 열람한다(제출칸 없음 — 생성 시 자동저장). 갤러리 비공개 (dice-builder).
     */
    | "dice_builder"
    /**
     * rps_sim / rps_fill / rps_judge — 27차 가위바위보 인터랙티브 빌더 3종(rps-builders). dice_builder 와
     * 같은 성격(순수 클라이언트·서버/AI 없음·'입력/체험 → 코드 자동 생성 → MakeCode 붙여넣기, 제출칸 없음').
     *  · rps_sim   — A/B 버튼 순환을 화면에서 체험(LED 아이콘) → 순환 코드 생성(on_button_pressed A/B + show_hand).
     *  · rps_fill  — 정답(ai = randint(1, 3))을 입력 → (★미션★) 자리에 끼워 전체 코드 생성.
     *  · rps_judge — 9가지 경우(인간·AI·결과·LED아이콘) 드롭다운 조립 → if/elif + show_icon 코드 생성.
     * 상태(선택값)는 answers[key] 에 JSON 자동저장, 교사가 활동지로 열람. 갤러리 비공개.
     */
    | "rps_sim"
    | "rps_fill"
    | "rps_judge"
    /**
     * code_fill — 코드 빈칸 채우기 (28차 똥피하기). 전체 코드가 한 블록 안에 읽기전용 등폭으로
     * 보이고, 코드 중간의 `{{토큰}}` 자리마다 **인라인 2줄 편집칸**이 끼어 있다. 학생이 그 칸만
     * 채우면 고정부와 합쳐 완성 코드가 되고, '완성 코드 복사' 로 전체를 복사한다(빈 칸이 하나라도
     * 있으면 복사를 막고 그 칸으로 안내 → 출력에 `{{}}`/`___`/빈 줄이 안 남아 MakeCode 변환 안전).
     * 순수 클라이언트(서버·AI 없음, 자동채점 없음). 입력은 answers[key] 에 {토큰: 글자} JSON 으로
     * 자동저장돼 교사가 활동지로 열람한다. 갤러리 비공개 (code-fill · codeTemplate · codeSlots).
     */
    | "code_fill"
    /**
     * html_play - 36차 「나만의 게임」 미리보기. 학생이 HTML 한 파일을 붙여넣으면(또는 바이브 코딩 칸
     * htmlFromVibeKey 의 마지막 코드를 가져오면) 포털 안 sandbox iframe(srcdoc, allow-scripts 만)으로
     * 실행한다. allow-same-origin 이 없어 포털 쿠키·저장소에 못 닿고, 팝업·알림창·위쪽 이동도 막힌다.
     * 답은 answers[key] 에 HTML 그대로(maxLength 까지) 저장된다 (html-play · html-sandbox.ts).
     */
    | "html_play"
    /**
     * games_board - 게임 모음(/games)의 카드·피드백 댓글을 수업 단계 안에 그대로 띄운다(36차 첫 활동).
     * 「오늘 내가 남긴 피드백 N개」를 함께 보여 준다. 답을 저장하지 않는다(game-board · game-feedback).
     */
    | "games_board"
    /**
     * game_vote - 우리 반 대표 게임 투표 (37차). 반 친구 게임을 익명(게임 이름 또는 「게임 N」)으로
     * 학생마다 섞어 보여 주고, 해 본 뒤 activity.gameVote 규칙대로 표를 낸다. 표는 gameVotes 에
     * 반별로 저장한다(answers 에 안 남는다) (game-vote-panel · game-vote.ts).
     */
    | "game_vote"
    /** game_vote_result - 교사가 확정한 대표 게임 발표(순위·실행, 대표 게임만 만든 사람 공개) (37차) */
    | "game_vote_result"
    /**
     * explore_play · explore_vote · explore_summary - 대표 게임을 뺀 1~4반 모든 게임을 익명으로 해 보고
     * 해 본 게임에 투표하는 41차 칸. 규칙은 activity.exploreVote, 기록은 exploreVotes 에 따로 저장한다
     * (37차 gameVotes·반대항전 기록과 섞이지 않는다). answers 에 안 남는다 (explore-vote-panel · explore-vote.ts).
     */
    | "explore_play"
    | "explore_vote"
    | "explore_summary"
    /**
     * contest_play · contest_result - 2차 반대항전 (42차). 41차 투표로 뽑힌 게임을 휴대폰으로 하며 기록을 겨룬다.
     * 규칙은 activity.contestRound, 기록은 contestRoundScores 에 따로 저장한다(1차 반대항전 artifactFeedbacks 와 섞이지 않는다).
     * answers 에 안 남는다 (contest-round-panel · contest-round.ts).
     */
    | "contest_play"
    | "contest_result"
    /**
     * my_feedback - 내 작품에 친구들이 남긴 피드백 모아 보기 (38차 ② 내 게임 고치기). 갤러리 API 의
     * received 를 그대로 읽어 보여 준다. 답을 저장하지 않는다 (my-feedback-list).
     */
    | "my_feedback"
    /** 38차 후보 게임 계속 하기·기록 도전: 후보 게임 시험 화면(감상)을 활동지 칸 안에 띄운다 (candidate-role) */
    | "candidate_gallery"
    /**
     * code_choose — 코드 빈칸 '선택'으로 채우기 (31차 미션② 리스트 리팩토링). code_fill 과 달리 자유 타자가
     * 없다. 왼쪽에 참조 코드(codeRefTemplate, 읽기전용 '변수 하나하나' 완성본)를, 오른쪽에 리팩토링 코드
     * (codeTemplate, `{{토큰}}` 자리)를 **좌우로 나란히** 보여 주고, 오른쪽 빈칸마다 보기(codeSlots.options,
     * 오답 포함)를 드롭다운으로 고른다. 「확인」을 누르면 codeSlots.answer 와 대조해 칸마다 정답/오답을
     * 표시하고, 모두 맞으면 왜 그런지 한 줄(codeSlots.why)과 '완성 코드 복사' 가 열린다. 양쪽 모두 줄 번호
     * 거터(선택·복사에 안 딸려옴). 선택값은 answers[key] 에 {토큰: 고른 보기} JSON 으로 저장(교사 열람).
     * 순수 클라이언트(서버·AI 없음) (code-choose · codeRefTemplate · codeTemplate · codeSlots.options/answer/why).
     */
    | "code_choose"
    | "submit";
  /**
   * echo 가 다시 보여줄 답들.
   *
   * 한 시간에 여러 단계를 지나는 차시에서는 **앞 단계 답이 화면에서 사라진다.**
   * "앞에서 쓴 한 줄을 그대로 넣어도 돼요" 라고 안내해 놓고 그 한 줄을 안 보여주면,
   * 학생은 기억으로 다시 쓰거나 그냥 새로 지어낸다. 되돌아가기가 꺼진 수업에서는
   * 볼 방법 자체가 없다.
   */
  echoKeys?: { key: string; label: string; copy?: boolean }[];
  /**
   * echo 를 작은 글씨로 촘촘히 보이고, 위에 「전부 복사하기」 단추 하나를 둔다 (34차 ⑤ 구현:
   * ①~④ 에 쓴 것을 보며 프롬프트를 쓰게). 값은 화면의 답(state)에서 읽어 앞 단계를 고치면 바로 바뀐다.
   */
  echoCompact?: boolean;
  /**
   * 문항 아래에 붙는 큰 링크 단추.
   *
   * 캔바 초대 주소처럼 **글자로 보여주면 안 되는** 주소가 있다. 토큰이 붙어 100자가
   * 넘는데, 중1에게 그걸 손으로 옮겨 적으라고 하면 그 자리에서 수업이 멈춘다.
   *
   * 새 창으로 연다 — 같은 창에서 나가면 쓰던 답이 날아간다.
   */
  linkUrl?: string;
  linkLabel?: string;
  /**
   * 이 링크(linkUrl)는 앞의 다른 링크를 연 뒤에야 활성화된다 (그 문항 key).
   *
   * 12차시 엔트리 미로가 순서를 강제한다 — ② 미로는 ① 미로를 한 번 연 뒤에야 열린다.
   * "열었는가"는 이 화면 안의 상태로만 본다(새로고침하면 다시 ①부터). 서버에 안 남긴다.
   */
  enabledAfterOpen?: string;
  /**
   * 이 문항의 링크(linkUrl)는 **다른 문항의 답이 정해진 값일 때만** 활성화된다.
   *
   * enabledAfterOpen 이 "링크를 열었는가"로 잠그는 반면, 이건 **답값**으로 잠근다. 조건을
   * 여러 개 주면 **모두 맞아야**(AND) 열린다. 각 조건은 answers[key] 가 equals(문자열 하나
   * 또는 여럿 중 하나)와 같은지를 본다. 예) 13차 지뢰찾기 게임은 미로 ①②③ status 가 모두
   * "다 풀었어요" 일 때만 켜진다. 답을 고르는 순간 화면이 다시 그려져 바로 반영된다.
   * 안 적은 문항엔 아무 영향이 없다(기존 동작 유지).
   */
  enabledWhen?: { key: string; equals: string | string[] }[];
  /** enabledWhen 이 아직 안 맞았을 때 잠긴 링크 밑에 보여줄 안내. 비면 기본 문구. */
  enabledWhenNote?: string;
  /**
   * 분반마다 다른 주소 (분반 열쇠 → 주소).
   *
   * 캔바 초대 주소가 분반별 그룹으로 따로 나 있다. 여기 넷을 다 적어 두고, **수업을
   * 만들 때 그 분반 것 하나만 골라 `linkUrl` 에 박고 이 필드는 지운다**
   * (db.ts 의 snapshotOf).
   *
   * 지우는 것이 핵심이다. 활동지는 학생 화면으로 통째로 내려가므로, 이 표가 남아 있으면
   * 화요일 1기 학생의 브라우저에 목요일 2기 초대 토큰까지 실려 간다 — 남의 분반
   * 캔바 그룹에 들어갈 수 있게 된다.
   */
  linkUrlByGroup?: Record<string, string>;
  /**
   * 칸이 비어 있을 때 앞 답으로 미리 채워 넣을 문장.
   *
   * `{키}` 자리에 그 칸의 답이 들어간다. 안 쓴 칸은 통째로 빠진다.
   *
   * 앞 답을 읽기 전용으로 옆에 보여주기만 하면 학생은 그것을 **손으로 옮겨 적는다.**
   * 45분에 뽑기까지 가야 하는 수업에서 그 시간이 아깝고, 옮겨 적다가 달라지기도 한다.
   * 미리 채워 두고 고치게 하는 편이 빠르고 정확하다.
   *
   * **이미 쓴 것은 절대 덮지 않는다.** 비어 있을 때 한 번만 채운다.
   */
  prefillTemplate?: string;
  /**
   * 문항 아래에 붙는 **읽기용 그림**. 차시가 주는 자료다 (image 종류와 반대다 —
   * 그쪽은 학생이 붙이는 사진이다).
   *
   * 교실배치도처럼 보고 답해야 하는 그림이 있다. 링크로 새 창에 띄우면 학생이
   * 그 창에서 안 돌아오고, 돌아와도 그림을 다시 못 찾는다. 답하는 칸 바로 위에
   * 있어야 한다.
   */
  imageUrl?: string;
  /** 그 그림의 대체 텍스트. 안 적으면 문항 이름표를 쓴다 */
  imageAlt?: string;
  /**
   * 그림 너비. 기본("full")은 카드 너비를 꽉 채운다. "half" 면 절반만 차지한다
   * (작은 도식 — 예: 17차 좌표평면 — 이 화면을 다 먹지 않게). 안 적으면 full.
   * imageSide 를 쓰면 그쪽이 너비를 정하므로 이 값은 무시된다.
   */
  imageWidth?: "full" | "half";
  /**
   * 넓은 화면(md+)에서 설명과 그림을 좌우로 나눈다. "right" 면 그림이 오른쪽,
   * "left" 면 왼쪽. 설명은 늘 먼저다 — 스마트폰 폭에선 세로로 쌓여 설명 아래 그림이 온다.
   * 안 적으면 지금처럼 설명 아래에 그림을 가로로 깐다(imageWidth 가 너비를 정한다).
   */
  imageSide?: "left" | "right";
  /** imageSide 일 때 그림이 차지하는 너비 — 기본 "half"(1/2), "third"(1/3). 높이는 비율대로 자동 */
  imageSideWidth?: "half" | "third";
  /**
   * rows 가 한 줄에 받을 칸들. `emojis` 가 있으면 글칸 대신 이모지 고르기가 된다.
   */
  rowColumns?: RowColumn[];
  /** rows 에서 늘릴 수 있는 줄 수 (기본 10) */
  maxRows?: number;
  /** cloze(빈칸 채우기)가 보여줄 문장들. 각 줄의 □ 자리가 입력칸(또는 드롭다운)이 된다 */
  clozeLines?: ClozeLine[];
  /** cloze 아래에 AI 채점(제미나이) 단추를 띄운다 — 맞으면 칭찬, 틀리면 힌트 (clozeLines 에 정답 필요) */
  clozeGrade?: boolean;
  /**
   * code_fill(코드 빈칸 채우기)이 보여줄 전체 코드. `{{토큰}}` 자리마다 인라인 편집칸이 뜨고
   * 나머지는 읽기전용 등폭으로 보인다. 토큰은 codeSlots 의 token 과 1:1 로 맞춘다.
   */
  codeTemplate?: string;
  /**
   * code_choose(31차 미션②) 왼쪽에 보여줄 **참조 코드**(읽기전용, '변수 하나하나' 완성본). `{{토큰}}` 없이
   * 통째로 줄 번호와 함께 뜬다. 오른쪽(codeTemplate, 리스트 리팩토링)과 좌우로 대비돼 "같은 동작인데 짧다"
   * 를 보인다.
   */
  codeRefTemplate?: string;
  /** code_choose 왼쪽 참조 코드 칸의 제목(기본 "변수 하나하나"). */
  codeRefLabel?: string;
  /** code_choose 오른쪽 선택 코드 칸의 제목(기본 "리스트로 정리"). */
  codeChooseLabel?: string;
  /** code_fill 의 각 빈칸(토큰) 설정. token 은 codeTemplate 의 `{{token}}` 과 맞춘다 */
  codeSlots?: {
    token: string;
    label: string;
    /** 그 칸에 무엇을 적을지 뜻으로 돌려 적은 안내(정답 영어 키워드 직접노출 금지) */
    hint?: string;
    /** 입력칸 줄 수(기본 2) */
    rows?: number;
    /** 빈칸 안 흐린 예시(들여쓰기 안내 겸). 복사 출력엔 안 들어간다 */
    placeholder?: string;
    /**
     * code_choose 전용 — 이 빈칸의 드롭다운 보기(오답 포함). 있으면 자유 타자 대신 '고르기' 가 된다.
     * 순서대로 뜨므로(정답을 맨 앞에 두지 않는다) 눌러 맞추기 어렵게 그럴듯한 오답을 섞는다. code_fill 은
     * 이 값을 무시한다.
     */
    options?: string[];
    /**
     * code_choose 전용 — 모두 맞혔을 때 이 칸이 '왜 그런지' 한 줄 설명(리스트/인덱스/반복 의미). code_fill 은
     * 이 값을 무시한다.
     */
    why?: string;
    /**
     * code_choose 전용 - 이 빈칸에 대응하는 **왼쪽 참조 코드(codeRefTemplate)의 줄 번호들**(1부터).
     * 슬롯마다 색이 정해져 오른쪽 빈칸과 왼쪽 대응 줄을 같은 색으로 칠하고, 빈칸에 포커스·호버하면
     * 그 슬롯의 왼쪽 줄만 진하게(나머지는 흐리게) 보인다. 없으면 색 매칭 없이 예전처럼 그린다.
     * 옛 번들은 이 값을 모르고 무시하므로, 배포 전에 데이터에 먼저 실어도 화면이 깨지지 않는다.
     */
    refLines?: number[];
    /**
     * 정답 문자열(들여쓰기 포함). 자동 힌트(규칙 기반)가 블러 때 학생 입력과 대조해 '맞음(초록 체크)'·
     * '들여쓰기/대소문자/철자/일반' 힌트를 **클라이언트에서 즉시** 판정하는 데 쓴다(교사 확정 A안).
     * 그래서 lesson DTO 로 그대로 내려간다 — devtools 로 보일 수 있으나 저위험 채우기 과제라 감수.
     * 'AI 도움' 버튼의 서버 프롬프트에도 이 값이 쓰이되 "정답은 말하지 말고 방향만" 으로 지시한다.
     */
    answer?: string;
  }[];
  /**
   * submit 이 **최종 제출을 마친 학생에게만** 띄우는 링크.
   *
   * 먼저 끝낸 학생에게 줄 것이 필요하다. 남은 시간에 할 일이 없으면 옆 사람을
   * 건드리고, 그러면 아직 고치는 중인 학생이 끊긴다.
   *
   * 활동지의 linkUrl 과 다르다 — 그쪽은 문항 아래에 늘 뜬다. 이 링크는 3단계에
   * 닿은 학생 화면에만 나오므로, 아직 못 낸 학생에게는 보이지 않는다.
   */
  doneLinks?: { label: string; url: string }[];
  /**
   * scam_sim 이 보여줄 장면들 (개인정보 침해 체험, 9차시).
   *
   * 한 문항이 여러 장면을 차례로 지난다. 답은 "맞힌 장면 수/전체" 한 줄로만 저장한다 —
   * 무엇을 눌렀는지는 교사가 볼 일이 없고, 활동지에 채점표를 남기는 것이 이 활동의
   * 목적도 아니다.
   */
  scenes?: ScamScene[];
  /**
   * masking 이 가릴 문장들.
   *
   * 조각으로 쪼개 두고, 개인정보인 조각에 `hide: true` 를 찍는다. 학생이 조각을 눌러
   * 가리면 ●●● 이 된다.
   */
  maskLines?: MaskLine[];
  /**
   * typing_game 이 입력하게 할 파이썬 낱말·코드 줄 (12차). 순서대로 한 줄씩 친다.
   * 안 주면 컴포넌트 기본 목록을 쓴다 (typing-game 참조).
   */
  typingPrompts?: string[];
  /**
   * 외부 타자게임 웹앱 주소 (12차, 선택). **있으면** 내장 타자게임 대신 이 URL 을
   * iframe 으로 얹고, 그 앱이 끝날 때 보내는 점수 메시지
   * (`window.parent.postMessage({ type: "typing-score", score: 0~100 }, "*")`)를 받아
   * 최고점을 helper_typing 에 저장한다(ScamSim 의 postMessage 수신과 같은 방식). **없으면/빈
   * 문자열**이면 내장 게임 그대로다 — 저장 키(helper_typing)와 리더보드는 어느 쪽이든 같다.
   */
  typingUrl?: string;
  /** diagnostic 이 낼 진단 문항들 (12차). 자동 채점해 0~100 점수를 answers 에 남긴다 */
  diagnosticItems?: DiagnosticItem[];
  /**
   * and_quiz(30차) 문항 명세 — 두 조건과 각각의 참/거짓. 전체 결과는 cond1True && cond2True.
   * 상황 그림은 같은 문항의 imageUrl/imageSide 로 붙인다.
   */
  andQuiz?: {
    /** 조건 1 설명 (예: "똥이 맨 아랫줄에 닿았다") */
    cond1: string;
    /** 조건 2 설명 (예: "똥이 주인공과 같은 칸이다") */
    cond2: string;
    /** 조건 1 의 참/거짓 정답 */
    cond1True: boolean;
    /** 조건 2 의 참/거짓 정답 */
    cond2True: boolean;
    /** 상황 그림 — 컴포넌트가 우측에 2단으로 그린다(공유 래퍼의 imageSide 를 쓰지 않는다) */
    imageUrl?: string;
    imageAlt?: string;
  };
  /** 칸 옆에 복사 단추를 붙인다 (다른 곳에 붙여 넣을 값일 때) */
  copyable?: boolean;
  /**
   * 학생이 답한 값이 아니라 **정해진 글**을 복사하게 한다. 안내(note)에도 붙는다.
   *
   * 캔바 로그인의 학교 계정 주소가 이것이다. `{학교계정}` 같은 치환도 그대로 걸리므로
   * 학생마다 자기 주소가 복사된다 (worksheet-view 의 named 참조).
   *
   * copyable 과 다른 점: copyable 은 그 문항의 답을 복사하고, 이쪽은 답이 아예 없는
   * 자리에서 쓴다. 읽기 전용 칸으로 함께 그려서, 복사가 막히는 기기에서는 그 칸을
   * 골라 주는 것으로 물러난다.
   */
  copyText?: string;
  /**
   * 문항 아래에 붙는 **읽기용 코드 블록** (프로그래밍·피지컬 컴퓨팅 단원, 12차~).
   *
   * 고쳐 쓸 스타터 코드를 **들여쓰기까지 그대로** 보여주고 복사 단추를 붙인다. 중1의 첫
   * 텍스트 코딩이라 빈 화면 대신 "이 코드를 고쳐 써" 로 시작하는데, hint 는
   * whitespace-pre-line 이라 파이썬 들여쓰기(여러 칸 공백)가 뭉개진다. 그래서 코드는 이
   * 필드로 준다 — 등폭 글꼴 readonly 칸이라 들여쓰기가 보존되고, 복사해 외부 편집기
   * (python.microbit.org 등)에 붙여 고쳐 쓴다. copyText 와 달리 여러 줄·등폭이고 치환
   * (named)을 걸지 않는다 — 코드는 학생마다 같다. 없으면 안 그려진다(기존 차시 무영향).
   */
  code?: string;
  /**
   * code 블록의 "코드 복사하기" 단추를 숨긴다 (16차 직접 타이핑).
   *
   * 참고 코드는 읽기용으로 그대로 보이되, 학생이 복사 대신 손으로 한 줄씩 치게 하려는 차시가
   * 켠다. 코드 자체는 안 바뀌고 단추만 사라진다. **안 주면 지금 그대로** — 다른 차시의 code
   * 문항은 복사 단추가 그대로 뜬다(순수 추가).
   */
  noCopy?: boolean;
  /**
   * vibe_code 가 Gemini 에게 바탕으로 줄 '현재 게임 코드' (22차 완성 게임 = 21차 최종). 서버가 이 값을
   * 시스템 프롬프트에 심어 학생 프롬프트대로 기능을 더한다. 클라이언트가 보낸 코드는 신뢰하지 않는다 —
   * 서버가 이 필드에서만 읽는다. 학생 화면 code 블록과 달리 이건 서버 전용 입력이다(화면엔 안 그린다).
   */
  vibeBaseCode?: string;
  /**
   * vibe_code 의 대상 환경 — AI가 어떤 종류의 코드를 만들지, 생성 코드 아래 '열기' 링크가 어디로 갈지 정한다.
   *
   *  · "turtle"(기본) — 22차: 파이썬 turtle '똥피하기'. 화면 글씨는 영어, OneCompiler 터틀로 연다.
   *  · "microbit" — 25차: MakeCode static Python 만보기. '걸음' 변수를 바탕으로 요청 기능을 더한 전체
   *    프로그램을 만들고, makecode.microbit.org 로 연다(MicroPython·터틀 아님).
   *
   * 안 주면 "turtle" — 22차 문항은 그대로다(순수 추가). vibe-code.ts 가 대상별 시스템 프롬프트를,
   * vibe-code-panel.tsx 가 대상별 열기 링크·안내를 고른다.
   */
  /*
   *  · "html" - 36차: 한 파일짜리 HTML 게임(HTML+CSS+JS). 외부 파일·네트워크 없이 그대로 돌아가야 한다.
   *    열기 링크 없이 포털 안 미리보기(html_play)에서 sandbox 로 실행한다.
   */
  vibeTarget?: "turtle" | "microbit" | "html";
  /**
   * vibe_code 전용 - 「기획으로 프롬프트 채우기」(36차). 이 칸들의 답을 이름표와 함께 모아 프롬프트 칸에
   * 채워 준다. 학생은 고쳐서 보내거나 「프롬프트 복사」로 다른 곳에 쓸 수 있다.
   */
  vibePromptFrom?: { key: string; label: string }[];
  /** vibePromptFrom 으로 채울 때 맨 앞에 붙일 말 (예: "아래 기획대로 ... 게임을 만들어 줘") */
  vibePromptIntro?: string;
  /**
   * microbit 바이브 패널 문구에 쓰는 '만든 것' 이름 — 안내·입력 라벨의 "{noun}와 관련된 기능만",
   * "{noun}에 어떤 기능을…". 안 주면 "만보기"(25차). 26차 주사위·27차 가위바위보가 여기서 덮어쓴다.
   * (turtle 문구는 고정이라 이 값을 쓰지 않는다.)
   */
  vibeNoun?: string;
  /**
   * microbit 바이브 입력칸의 예시(placeholder) 덮어쓰기. 안 주면 25차 만보기 예시('걸음 수…').
   */
  vibePlaceholder?: string;
  /** 바이브 코딩 입력칸 위 제목 덮어쓰기 (34차). 없으면 기본 문구 */
  vibePromptLabel?: string;
  /** 보내기 단추 글자 덮어쓰기 (34차 「바이브 코딩 하기」). 없으면 「AI에게 코드 받기」 */
  vibeSendLabel?: string;
  /**
   * vibe_code 전용 - "내 코드로 이어서 부탁하기"(33~34차 수행평가). 켜면 학생이 출발점을 고른다:
   * 처음 코드(vibeBaseCode) / 마지막으로 받은 코드에서 이어서 / 내 코드 붙여넣고 이어서.
   * '이어서' 는 서버가 저장된 기록에서 직접 꺼낸다(클라이언트 값을 믿지 않음). '내 코드' 는 6000자까지.
   * 꺼 두면(기본) 예전처럼 매번 vibeBaseCode 에서 새로 만든다.
   */
  vibeContinue?: boolean;
  /**
   * vibe_code 전용 - 이 칸 기록이 아직 없을 때 '이어서' 가 출발할 다른 바이브 칸의 키(예: 34차가 "mb33_vibe").
   * 기록은 학번별 공유 답안 문서에 있어 차시를 넘어 이어진다.
   */
  vibeContinueFromKey?: string;
  /** html_play 전용 - 「AI가 만든 마지막 코드 가져오기」가 읽을 vibe_code 칸의 키 (36차) */
  htmlFromVibeKey?: string;
  /**
   * ai_review 가 AI 에게 보낼 답들. 순서대로 이름표를 붙여 함께 보낸다.
   * 안 쓴 칸은 자동으로 빠진다 — 학생이 비워 둔 것까지 "왜 안 썼냐"고 묻지 않는다.
   */
  reviewFields?: { key: string; label: string }[];
  /**
   * ai_review 를 이 문항 몫으로 학생당 몇 번까지. 0 이면 무제한(33차, 교사 결정). 안 주면 세션 전체 1인 3회(기본).
   */
  reviewLimit?: number;
  /**
   * ai_review 단계 점검 모드(33차). 이 글(최소 분량 기준)을 주면 AI 가 ① 오탈자 ② 분량 ③ 문맥 을 차례로
   * 짚고 방향 질문을 한다. 답·완성 문장·고친 문장은 주지 않는다. reviewCount 는 5 를 권한다(점검 3 + 질문 2).
   */
  reviewRubric?: string;
  /** list 문항의 칸 추가 단추 글자 (기본 "+ 칸 추가"). 33차 「+ 기능 추가」 */
  addLabel?: string;
  /**
   * ai_review 가 받아 올 질문 개수. 기본 2.
   *
   * 3 이상이면 프롬프트가 각도까지 지정한다 — 누가 쓰는가 · 정말 필요한가 ·
   * 써 보면 헷갈리지 않는가. 개수만 늘리면 같은 것을 세 번 다르게 묻는다
   * (ai-review.ts 의 buildPrompt 참조).
   */
  reviewCount?: number;
  /**
   * ai_review 의 프롬프트를 이 문항 맥락으로 갈아끼운다 (11차시 논술 Grill).
   *
   * 기본 프롬프트는 진로탐색(인간과 인공지능)의 **"앱 기획 검토"** 전용이다 —
   * "너는 … 앱 기획을 함께 검토하는 조력자다 … 학생이 오늘 만든 것". 디지털 윤리
   * 논술에 그대로 쓰면 논술 답을 "앱"으로 간주해 엉뚱한 각도로 묻는다.
   *
   * 그래서 문항이 persona 한 줄과, AI 가 보는 대상이 무엇인지(subject)를 직접 정할 수
   * 있게 한다. **안 주면 지금 그대로** — 기존 hai 차시 동작은 하나도 바뀌지 않는다
   * (ai-review.ts 의 buildPrompt 참조).
   */
  reviewPersona?: {
    /** "너는 …" 자리에 들어갈 조력자 정의 한 줄 */
    role: string;
    /** AI 가 보는 대상. "학생이 오늘 만든 것" 대신 "학생이 고른 사례와 쓴 의견" 같은 것 */
    subject: string;
  };
  /**
   * ai_review 가 실패했을 때 대신 나갈 고정 질문 (이 문항 전용).
   *
   * 기본 FALLBACK_QUESTIONS 는 앱 기획 전용("이 앱을 쓸 사람을 …")이라 논술에 안 맞는다.
   * 여기 논술용 질문을 넣어 두면 Gemini 가 죽어도 맥락에 맞는 질문이 나간다.
   * **안 주면 기본값** — 기존 차시는 그대로다.
   */
  reviewFallback?: string[];
  /**
   * 붙여넣기를 막는다 (11차시 복붙 방지). text·long 입력에서만 뜻이 있다.
   *
   * 켜면 onPaste·우클릭·Ctrl/⌘+V 를 막아 **직접 타이핑을 유도**한다. 노트북(데스크톱)
   * 전제이고 완벽 차단은 아니다(개발자도구 등으로 우회 가능) — 목적은 AI 답을 통째로
   * 옮겨 붙이는 것을 번거롭게 만들어 자기 말로 다시 쓰게 하는 것이다. 오픈북이라
   * AI 참고 자체는 허용하되, 옮길 때 한 번은 자기 손을 거치게 한다.
   *
   * **안 주면 지금 그대로** — 다른 차시 입력칸은 붙여넣기가 된다.
   */
  noPaste?: boolean;
  /**
   * choice 문항을 「확정」 단추로 잠근다 (11차시 사례 고르기). 학생이 하나 고른 뒤
   * 확정을 누르면 선택이 잠겨 더 못 바꾼다. 잠금은 동반 키(`${key}__locked`)에 "1" 로
   * 저장돼 새로고침에도 유지되고, 답(question.key) 자체는 고른 라벨 그대로다 — 다운스트림
   * (case_story·submit·reviewFields)이 읽는 값은 안 바뀐다. **없으면 지금 그대로**(자유 변경).
   */
  confirmLock?: boolean;
  /**
   * case_story 가 읽을 choice 문항의 key (11차시). 그 칸에 저장된 답(고른 보기 문구)과
   * stories[].match 를 견줘 맞는 지문 하나만 펼친다. 안 고르면 안내만 뜬다.
   */
  storySourceKey?: string;
  /**
   * list 가 처음 보여줄(그리고 최소로 요구하는) 칸 수. 기본 2 (11차시 대처방안).
   */
  minItems?: number;
  /**
   * list 가 늘릴 수 있는 최대 칸 수. 기본 6.
   */
  maxItems?: number;
  /** list 각 칸의 placeholder */
  itemPlaceholder?: string;
  /**
   * case_story 가 펼칠 고정 지문들. `match` 는 storySourceKey 칸의 값(고른 보기 문구)과
   * **정확히 같아야** 한다 — 시드에서 choices 와 한 배열로 만들어 어긋나지 않게 한다.
   *
   * `image` 는 그 사례의 삽화(4컷 만화 등) 정적 파일 경로(예 `/lesson11-case-1.png`).
   * 있으면 지문 위에 그림을 함께 띄운다. 없으면 지문만 — 없어도 동작에 지장 없다.
   */
  stories?: { match: string; text: string; image?: string }[];
  /**
   * comfort_bot 이 챗봇 맥락으로 쓸 상황 전문들. `match` 는 situationSourceKey 칸의 값
   * (고른 보기 문구)과 **정확히 같아야** 한다 — 시드에서 choices 와 한 배열로 만들어 어긋나지
   * 않게 한다. `text` 는 서버에서만 시스템 프롬프트에 들어가고 학생 화면에는 note 로 따로 보인다.
   */
  situations?: { match: string; text: string }[];
  /**
   * comfort_bot 이 챗봇 맥락으로 쓸, 학생이 고른 상황 choice 문항의 key. 그 칸의 답(고른 보기
   * 문구)과 situations[].match 를 견줘 상황 전문 하나를 서버가 고른다 (case_story 의
   * storySourceKey 와 같은 방식).
   */
  situationSourceKey?: string;
  /**
   * comfort_bot 이 챗봇 시스템 프롬프트를 짤 때 읽어 올 **학생의 설계 칸들**. 앞 단계에서 쓴
   * 페르소나·말투·물어볼 것·위로/조언 방식 문항의 key 와 라벨을 준다(ai_review 의 reviewFields
   * 와 같은 방식). 서버가 그 답을 모아 챗봇의 성격으로 심는다.
   */
  designKeys?: { key: string; label: string }[];
  /**
   * comfort_bot 화면에 띄울 "이 대화는 선생님이 볼 수 있어요" 안내 문구. 안 주면 기본 문구가
   * 나온다. 투명성 안내라 이 값이 없어도 컴포넌트가 기본 문구를 반드시 보인다.
   */
  botNotice?: string;
  /**
   * rules_result 가 집계할 **규칙 rows 문항의 key**. 서버(rules-compile)가 이 분반 전체 학생의
   * 그 칸(rows)을 모아 Gemini 로 하나의 표로 정리한다. situationSourceKey 와 같은 참조 방식이다.
   */
  rulesSourceKey?: string;
  /**
   * dilemma_game 의 라운드 수 (기본 10). 반복 죄수의 딜레마 훅에서 쓴다. 점수표는 고정
   * (협력·협력 3/3 · 배신·협력 5/0 · 협력·배신 0/5 · 배신·배신 1/1), 상대는 팃포탯(1라운드 협력,
   * 이후 학생의 직전 선택을 따라함). 결과(라운드별 선택·총점)만 answers 에 저장한다 —
   * 클라이언트에서 계산하고 서버·Gemini 는 쓰지 않는다 (dilemma-game).
   */
  dilemmaRounds?: number;
  /**
   * relay_draw 의 제시어(주제) 풀. 교사가 모둠을 나눌 때 이 풀에서 모둠별 주제를 하나씩 뽑는다.
   * 주제는 배정 뒤 고정이며 학생이 직접 정하거나 바꿀 수 없다(서버가 학생 입력을 받지 않는다).
   * 안 주면 서버 기본 풀을 쓴다 (relay.ts 의 DEFAULT_RELAY_TOPICS).
   */
  relayTopics?: string[];
  /**
   * streams_broadcast(동기화 개인전)에서 **한 장당 학생 배치 제한 시간(초).** 교사가 숫자를
   * 뽑고 다음 장을 뽑기 전까지 학생이 배치할 시간이다. 0이 되면 빈 칸 맨 왼쪽에 자동 배치된다.
   * 안 주면 기본 30초(streams-broadcast.ts 의 DEFAULT_STREAMS_DRAW_SECONDS). 0이면 제한 없음.
   * relay_draw 의 relayTurnSeconds 와 같은 컨벤션(클라이언트 카운트다운·자동 처리).
   */
  streamsDrawSeconds?: number;
  /** class_poll 의 문제들(차례대로). 정답·협력 번호는 학생 lesson DTO 로 안 보낸다 */
  pollItems?: PollItem[];
  /**
   * comfort_bot 프리셋. "comfort"(기본)=학생이 고른 상황·설계로 만든 감정 위로 챗봇(6회기 grill).
   * "empathy_dialogue"=감정 대화 연습 봇(6회기 wrapheal ②) — 상황 선택·설계 없이, 봇이 감정 상황을
   * 꺼내고 학생이 배운 공감(상황 되짚기+감정 알아주기)으로 응답을 이어 간다. 시스템 프롬프트가 다르다.
   * empathy_dialogue 는 situationSourceKey·situations·designKeys 가 필요 없다(고정 프롬프트).
   */
  botPreset?: "comfort" | "empathy_dialogue";
  /**
   * ai_feedback 이 AI 에게 보낼, 학생이 쓴 답 칸들. 순서대로 라벨을 붙여 함께 보낸다
   * (ai_review 의 reviewFields · comfort_bot 의 designKeys 와 같은 방식). 학번·이름은 안 보낸다.
   */
  feedbackFields?: { key: string; label: string }[];
  /**
   * ai_feedback 프롬프트 종류. "imessage"=나 전달법 3요소(상황·감정·바람) 점검,
   * "empathy"=공감 문장 2요소(상황 되짚기·감정 알아주기) 점검,
   * "conflict"=갈등 상황의 입장·감정·원하는 것이 잘 구분됐는지 점검. 안 주면 imessage.
   */
  feedbackVariant?: "imessage" | "empathy" | "conflict" | "code";
  /**
   * feedbackVariant: "code" 채점 기준 — 학생이 낸 코드가 '무엇을 어떻게 채워야 맞는지'를 적는다
   * (서버 전용: student/lesson 이 떼고 보낸다). ★★★ 가 남아 있으면 틀림. 정답 낱말은 힌트에서 안 드러낸다.
   * 예(17차 구현 1단계): shape 는 "square", 선 안 그리기는 penup(), 위치는 goto(0, -200). ★★★ 남으면 틀림.
   */
  checkGoal?: string;
  /**
   * submit 이 판정할 칸들. 없으면 article-check 의 ARTICLE_RULES 기본값을 쓴다.
   *
   * `minSentences` 는 **문장 수** 최소치다. 글자 수가 아닌 이유는, 교사가 교실에서
   * 구두로 안내하는 것이 "세 줄 이상" 이기 때문이다 — 학생이 듣고 이해한 기준과
   * 화면이 말하는 기준이 같아야 한다. 줄바꿈도 문장으로 센다 (countSentences).
   *
   * 빈 칸과 문장이 모자란 칸만 2차 제출 문턱이 되고, 출처와 오탈자는 문턱에서 빠진다 —
   * 일부러 비우는 학생이 있고 오탐이 있기 때문이다.
   */
  submitFields?: {
    key: string;
    label: string;
    minSentences: number;
    /**
     * mode:"list" 면 이 칸은 list 문항이라, minSentences 를 **채워진 항목 수**의 최소치로
     * 쓴다(문장 수가 아니라). 없으면 지금처럼 문장 수로 센다 (article-check).
     */
    mode?: "list";
  }[];
  /**
   * scale_result 가 합산할 대상과 구간 규격 (scale-score.ts 의 ScaleConfig).
   *
   * sumKeys 로 지정한 choice 문항들의 답을 선지 배열(choices) index 로 점수화해 더하고,
   * reverseKeys 문항은 뒤집는다. 다 고르면 총점과 bands 로 정한 구간을 띄운다.
   */
  scale?: ScaleConfig;
  /**
   * emotion_lens 가 AI 에게 보낼 글이 들어 있는 칸.
   *
   * 즉석에서 새로 쓰게 하지 않는다. 앞 단계에서 **고민해서 쓴 글**을 그대로 보낸다 —
   * 렌즈 화면에 빈 칸을 하나 더 두면 학생은 거기에 한 줄로 대충 적고, 그러면 추측이
   * 얕아져서 견줄 것이 없어진다.
   */
  lensSourceKey?: string;
  /**
   * emotion_quiz 의 문항. `level` 순서(easy → mid → hard)로 단계가 열린다.
   *
   * **한 단계를 다 맞혀야 다음이 열린다.** 점수를 매겨 줄을 세우려는 것이 아니라,
   * 감정 낱말을 정확히 알고 넘어가게 하려는 것이다 — 표현은 낱말을 알아야 시작된다.
   * 그래서 틀리면 해설을 보고 **그 문항만** 다시 푼다. 맞힌 것은 다시 안 묻는다.
   */
  quizItems?: {
    level: "easy" | "mid" | "hard";
    prompt: string;
    choices: string[];
    answerIndex: number;
    /** 왜 그 낱말인지. 맞히든 틀리든 채점 뒤에 보여준다 */
    explain: string;
  }[];
  /**
   * 세 단계를 다 깬 뒤에 할 말. 안 적으면 감정 낱말 퀴즈용 기본 문구가 나온다.
   *
   * 같은 퀴즈 부품을 낱말 익히기에도, 수행평가 채점 기준 익히기에도 쓴다.
   * 끝나고 할 말이 서로 다르다.
   */
  quizDoneMessage?: string;
  /**
   * choice 의 보기를 다른 choice 문항의 답에 따라 바꾼다 (마음 톡톡 6회기 갈등 입장 고르기).
   * sourceKey 칸의 답(고른 상황 라벨)에 맞는 보기 배열을 optionsByMatch 에서 찾아 choices 대신 쓴다.
   * 소스를 아직 안 골랐으면 보기 대신 안내만 뜬다. optionsByMatch 의 키는 sourceKey 칸의 choices
   * 문구와 정확히 같아야 한다(시드에서 한 곳에 정의해 어긋나지 않게 한다).
   */
  choicesBySource?: { sourceKey: string; optionsByMatch: Record<string, string[]> };
  /**
   * choice 의 보기.
   *
   * 보기 문구 안에 판단 근거를 넣어 둔다. 5차시에서 "곧 가져간다 / 나중에 / 사람이 계속"
   * 처럼만 두면 중1은 근거 없이 찍는다. "순서가 정해져 있어서 — 곧 가져간다" 로 적어 두면
   * 고르는 순간 이유를 함께 고르게 되고, 따로 설명할 필요가 없어진다.
   */
  choices?: string[];
  maxLength: number;
  /**
   * 질문 아래에 붙는 낱말 보기.
   *
   * hint 로는 모자란 경우가 있다. 3차시에서 "그림에 넣은 핵심 기술의 이름"을 물었더니
   * 중1이 **첨단 기술이라는 말 자체를 몰라** 칸을 비웠다. 예시 한 줄이 아니라 고를 수
   * 있는 목록이 눈앞에 있어야 한다.
   *
   * 눌러서 칸에 넣어 주지는 않는다. 답으로 원하는 것은 "로봇"이 아니라 "음식을 나르는
   * 로봇"이라서, 눌러 넣게 하면 낱말만 남고 생각이 빠진다.
   */
  examples?: string[];
  /**
   * examples 상자의 안내 문구. 안 적으면 그림 차시 기본값(첨단 기술 · 로봇 예시)이 나온다.
   *
   * 감정 낱말을 보여주는 차시에 기본값이 그대로 나가면 "첨단 기술이란 이런 것들이에요"
   * 가 감정 낱말 위에 붙는다. 중1은 안내를 지시로 읽으므로 엉뚱한 안내는 없는 것보다 나쁘다.
   */
  examplesNote?: { heading: string; hint: string };
  /**
   * 이 문항을 어느 단계에서 보여줄지.
   *
   * 비우면 활동지(worksheet) 단계에 나온다 — 지금까지의 차시가 전부 그렇다.
   *
   * 선택과목은 한 시간에 문제 정의 · MVP 기획 · 만들기 · AI 검토를 차례로 지나간다.
   * 이걸 활동지 하나에 다 넣으면 학생이 첫 칸에서 붙잡혀 끝까지 못 간다. 교사가 단계를
   * 넘기면 그 단계 문항만 보이게 해야 시간을 끌고 갈 수 있다.
   */
  phase?: LessonPhase;
}

/**
 * 동료 검토에서 필수 2편을 **누구에게 배정할지** 정하는 방식.
 *
 *  - "cyclic"(기본) — 제출자를 학번순으로 세우고 내 뒤 두 명을 준다 (gallery.ts 의 assignPeers).
 *    모든 앱이 정확히 두 번씩 배정되지만, 학번이 가까운 사람끼리 이어진다.
 *  - "random" — 제출자 순서를 **세션마다 한 번** 결정적으로 섞은 뒤 같은 순환 로직을 얹는다.
 *    여러 반이 한 분반에 섞여 있어 학번순이면 같은 반끼리 몰리는 차시(인간과 인공지능 5차시)에서 쓴다.
 *    섞되 폴링마다 다시 섞이지 않고(세션 시드), 모든 앱은 여전히 정확히 두 번 배정된다.
 *
 * 안 적으면 "cyclic" — 지금까지의 모든 동료 검토 차시(정보과·마음 톡톡 등)는 이 값이 없어
 * 기존 학번순 순환 그대로다. 이 값을 켠 세션만 랜덤이다.
 */
export type PeerAssignMode = "cyclic" | "random";

/**
 * 그림판 캔버스의 밑그림(가이드).
 *
 * 저장되는 획이 아니라 **화면에만** 그려진다 — 학생이 그 위에/안에 그린다. 지금은 머리
 * 옆모습 윤곽선("head") 하나뿐이다(마음 톡톡 8회기 '나의 뇌구조'). 없으면 흰 배경.
 */
export type DrawBackground = "head";

/**
 * 단계별 교사 검토 설정 (33차 수행평가). 단계마다 학생이 채울 칸과 최소 분량을 적는다.
 * 켜진 차시만 성찰 화면에 「선생님께 검토 받기」 가 뜨고, 대시보드에 단계별 진행·검토 칸이 뜬다.
 */
export interface StepReviewConfig {
  /**
   * 34차: 「선생님께 검토 받기」를 누르면 선생님 답을 기다리지 않고 바로 게임을 연다
   * (교사가 구현 피드백을 수업 뒤에 준다). 이 수업에서 요청했는지(출석 기록)로 연다.
   */
  instantUnlock?: boolean;
  /**
   * 마무리 단추·제목 글자 (35차 「최종 제출하기」). 없으면 「선생님께 검토 받기」.
   * 흐름은 같다 - 성찰 제출 + 요청 기록, instantUnlock 이면 바로 게임, 선생님 피드백은 대시보드에서 그대로.
   */
  submitLabel?: string;
  /** 요청한 뒤 보이는 안내 (없으면 「검토 요청을 보냈어요. 선생님이 수업 뒤에 봐 주실 거예요.」) */
  sentText?: string;
  steps: {
    phase: LessonPhase;
    label: string;
    /** minLines: 줄(또는 list 칸) 수 · minChars: 전체 글자 · minItemChars: list 칸마다 글자 */
    /** optional: 교사 팝업에만 보이고 검토 요청 조건에서는 뺀다 (34차 바이브 코딩 기록 - 외부 AI 를 쓴 학생도 있다) */
    fields: { key: string; label: string; minChars?: number; minLines?: number; minItemChars?: number; optional?: boolean }[];
  }[];
}

/** 선생님이 단계마다 남긴 말. steps 의 열쇠는 단계(phase). verdict good = 「잘했어요」 */
export interface StepFeedback {
  at: number;
  verdict: "good" | "revise";
  steps: Record<string, string>;
  /** 학생이 마지막으로 검토를 요청한 시각 - 이 요청에 대한 답인지 가른다 */
  forRequestAt?: number;
  /** 어느 차시·세션에서 준 피드백인가 (2026-11-27~). 없으면 그 전의 33차 피드백 */
  lessonNo?: number;
  sessionId?: string;
}

export interface ActivityContent {
  /**
   * 단계별 교사 검토(33차). 있으면 성찰에 검토 요청·단계 피드백, 대시보드에 단계 진행이 뜬다.
   * 학생 lesson API 가 이 값을 내려보내야 화면에 닿는다.
   */
  stepReview?: StepReviewConfig;
  /**
   * 활동지 전체에서 복사·잘라내기·붙여넣기를 막는다(33차). 문항별 noPaste 와 달리 화면 전체에 건다.
   */
  noClipboard?: boolean;
  /**
   * noClipboard 를 이 단계들에서만 건다 (34차: ①~④·마무리는 막고 ⑤ 구현은 링크·코드 붙여넣기를 위해 연다).
   * 비어 있으면 모든 단계에서 막는다(33차 그대로).
   */
  noClipboardPhases?: LessonPhase[];
  /**
   * 그림을 묶는 열쇠. **2차시와 3차시 차시 계획에 같은 값을 넣는다.**
   *
   * 그림은 sessionId 가 아니라 이 값으로 저장·조회된다. 그래서 2차시에 그리던 그림이
   * 3차시에 그대로 열리고, 태블릿이 죽어도 폰으로 로그인해 이어 그릴 수 있다.
   * 30분 수업에서 그리기를 두 차시로 쪼갠 이상 이것 없이는 설계가 성립하지 않는다.
   */
  activityId: string;
  /** 장소 선택지 */
  places: string[];
  /** 기본 연도 */
  year: number;
  worksheet: WorksheetQuestion[];
  /**
   * 그림판에서 열어 보는 첨단 기술 목록.
   *
   * 활동지의 examples 와 같은 값을 넣는다. 나누어 둔 이유는 **필요한 때가 다르기**
   * 때문이다. 활동지는 다 그린 뒤에 여는 화면이라, 거기에만 두면 정작 무엇을 그릴지
   * 정해야 하는 순간에는 볼 수가 없다.
   *
   * 비워 두면 그림판에 단추가 안 생긴다 (4차시처럼 그림이 없는 차시).
   */
  techExamples?: string[];
  /**
   * 그리기 첫 화면(장소 고르기)의 문구. 안 적으면 "어디를 그릴까요? / ○○년의 모습을
   * 상상해서 그릴 장소를 하나 고르세요".
   *
   * 3차시는 장소를 그리는 활동이라 기본 문구가 맞았다. 6차시는 **내 직업이 일하는
   * 모습**을 그리는데, 기본 문구만 보면 학생은 3차시처럼 아무 미래 도시를 그린다 —
   * 그러면 다음 시간 서술과 이어지지 않는다. 그리기 화면은 활동지와 따로 뜨는 화면이라
   * 안내를 여기 두지 않으면 닿을 방법이 없다.
   */
  drawPrompt?: { heading: string; body: string };
  /**
   * 그림 제목의 틀. 안 적으면 "○○년의 △△".
   *
   * `{장소}` 자리에 학생이 고른 장소가, `{연도}` 자리에 연도가 들어간다.
   *
   * 기본 틀은 **미래를 상상해 그리는 활동**을 전제한다. 마음 톡톡의 힐링 스페이스는
   * 미래가 아니라 지금 내가 쉬는 자리라, "2026년의 내 방" 이 어색하게 읽힌다.
   * 그림판 제목과 작품 카드 제목에 함께 쓴다.
   */
  artifactTitle?: string;
  /**
   * 그림판 캔버스 **배경 밑그림**. 안 적으면 흰 배경(지금까지의 차시).
   *
   * "head" 면 빈 머리 옆모습 윤곽선(껍데기)을 옅은 회색으로 깔아 준다. 마음 톡톡 8회기
   * '나의 뇌구조'가 그 안을 감정 색으로 채우는 활동이라 켠다. 밑그림은 저장되는 획이
   * 아니라 **화면에만** 그려지는 가이드다(artifact-canvas 의 drawArtifact 가 strokes 밑에 깐다).
   */
  drawBackground?: DrawBackground;
  /**
   * 장소 고르기 없이 그리기(draw) 단계에서 바로 그림판을 띄우고, 안내(drawPrompt.body, secondDraw.body)를
   * 그림판 위에 보여 준다. places 는 '그리기가 있는 차시' 판정에만 쓴다 (마음 톡톡 목2기 손그림 뇌구조).
   */
  drawSkipPlace?: boolean;
  /**
   * 감상 카드에서 그림판 그림(획·글자·장소)을 뺀다. 같은 통에 비공개 손그림(뇌구조)이 있는 차시가 켠다.
   * 거르는 자리는 서버 갤러리 라우트라 응답에 아예 안 실린다 (마음 톡톡 목2기 관계와 나).
   */
  galleryHideDrawing?: boolean;
  /**
   * 그리기(draw) 단계를 **손그림 대신 AI 이미지 생성**으로 바꾼다 (마음 톡톡 8회기 뇌구조).
   *
   * 켜면 draw 단계의 '그림 그리기' 탭이 DrawBoard 대신 뇌구조 이미지 패널을 띄운다. 학생이
   * 활동지(상황·감정·색·마음 크기)를 채우면 버튼이 켜지고, 누르면 서버가 그 학생 artifact 의
   * 답을 읽어 프롬프트를 조립해 Gemini(이미지 모델)로 그림을 그려 저장한다(/api/student/brain-image).
   *
   * 그림(artifact.brainImage)은 본인 것이고 친구에게 안 나간다. 이 값이 없으면 지금까지처럼
   * DrawBoard 로 손그림을 그린다(다른 그리기 차시엔 영향 없음). wrapheal 의 두 번째 그림판
   * (secondDraw, 인생 그래프)은 이 값과 무관하게 늘 손그림이다.
   */
  brainImage?: boolean;
  /**
   * 회고 뒤 그리기(wrapheal) 단계에 두는 **두 번째 그림판**(백지).
   *
   * 그림(artifact)은 활동당 하나만 저장되므로(activityId__학번), 한 차시에 그림을 둘
   * 그리려면 두 번째 것은 **슬롯**(activityId::graph)으로 따로 저장한다(gallery.ts 의
   * activityIdForSlot, artifact 라우트의 slot). 마음 톡톡 8회기 '인생 그래프'가 이것이다 —
   * 백지에서 손으로 굴곡 그래프를 그린다. 장소 선택 없이 바로 캔버스가 뜬다(places 가 비어 있음).
   *
   * 있으면 wrapheal 단계가 이 그림판 하나만 띄운다(탭 없음). 없으면 wrapheal 은 지금까지처럼
   * 활동지/그림 탭을 쓴다(마음 톡톡 3회기 힐링 스페이스는 이 값 없이 기존 방식 그대로).
   */
  secondDraw?: {
    heading: string;
    body: string;
    /** 그림판 제목 (예: "나의 인생 그래프") */
    title: string;
    /** 두 번째 캔버스 배경 밑그림 — 인생 그래프는 백지라 보통 생략 */
    background?: DrawBackground;
  };
  /**
   * 활동지를 그리기 **앞에** 둔다 (기본은 그리기가 앞).
   *
   * 기본 차례는 "그리고 나서 설명한다" 는 활동을 전제한다 — 정보과 3차시가 그렇다.
   * 반대인 활동이 있다. 마음 톡톡의 힐링 스페이스는 색·공간·물건을 먼저 정하고
   * 그것을 그리는 것이라, 그림판이 먼저 뜨면 학생이 백지부터 마주한다.
   *
   * 켜면 탭 차례가 바뀌고 처음 열리는 탭도 활동지가 된다.
   */
  worksheetFirst?: boolean;
  /**
   * 활동지 첫 화면의 문구. 안 적으면 "내 그림 설명하기 / ○○년의 △△ — 무엇을 그렸는지
   * 적어 주세요".
   *
   * 기본 문구는 **그림을 설명하는 활동지**를 전제한다. 6차시 활동지는 그림을 재료 삼아
   * 신문 기사를 쓰는 것이라, 기본값이 그대로 나가면 머리글만 보고 그림 설명을 적는다.
   * drawPrompt 와 같은 이유이고 같은 모양으로 둔다 — 그리기 화면과 활동지 화면은
   * 따로 뜨므로 안내가 각각 필요하다.
   */
  worksheetIntro?: { heading: string; body: string };
  /**
   * 활동지 아래 출처 두 칸의 예시.
   *
   * 기본값은 그림 활동을 전제한다("나무위키 — 자율주행"). 4차시(직업 조사)에 그대로
   * 두면 무엇을 찾아보라는 것인지 어긋난다 — 자율주행을 찾아본 학생은 없다.
   * 예시가 엉뚱하면 안 쓰는 것보다 나쁘다. 중1은 예시를 지시로 읽는다.
   */
  sourceHints?: { site: string; ai: string };
  /**
   * 출처 두 칸을 아예 안 띄운다 (기본값: 띄운다).
   *
   * 이 칸은 수행평가1이 "출처 밝히기 태도" 를 평가해서 고정으로 붙여 둔 것이다(PRD 7).
   * 그 평가가 없는 차시에서는 화면 끝에 안 쓰는 상자가 하나 더 있는 셈이고, 마지막
   * 단계마다 그것을 지나야 한다. 「인간과 인공지능」 3차시가 그 경우다 — 오늘 하는
   * 일은 자료를 찾는 것이 아니라 만든 것을 고치는 것이다.
   */
  sourcesEnabled?: boolean;
  /**
   * 감상 화면 왼쪽 필터를 무엇으로 세울지.
   *
   * 정하지 않으면 그림 활동 기준으로 **디지털 사회의 특성 · 장소**가 선다. 4차시처럼
   * 특성도 장소도 없는 차시에서는 그것이 아무것도 거르지 못하는 체크박스 다섯 개로
   * 남는다 — 눌러도 목록이 그대로라 학생은 화면이 고장 난 줄 안다.
   *
   * `answerKeys` 는 활동지 답의 키다. 그 칸들에 적힌 말이 그대로 필터 항목이 된다.
   * 많이 나온 순으로 세운다.
   *
   * `firstToken` 을 켜면 답의 **첫 낱말만** 필터 항목으로 쓴다. 덕목처럼 "존중 - 이유…" 로
   * 덕목 뒤에 설명을 함께 쓰는 자유서술 칸에서, 문장 전체가 아니라 덕목(존중/배려/…)으로 묶는다.
   * (공백·쉼표·하이픈·콜론·가운뎃점 앞까지를 첫 낱말로 본다 — 마음 톡톡 6회기 캘리그래피 덕목.)
   * `rowsKey.column` 형태(예: rule_ideas.type)로 rows 칸의 한 열만 집어낼 수도 있다(gallery 라우트).
   */
  galleryFacets?: { key: string; label: string; answerKeys: string[]; firstToken?: boolean }[];
  /**
   * 서로 구경하기를 여는가. 안 적으면 열린다 (지금까지의 차시가 전부 그렇다).
   *
   * **감정을 쓰는 차시에서는 반드시 false 로 막는다.** 「디지털 마음 톡톡」의 활동지에는
   * "최근 있었던 일" 과 그때의 감정이 들어간다 — 성찰 글과 같은 등급이라 친구에게 보이면
   * 안 되는 내용인데, 지금까지의 판정은 "활동지 문항이 있으면 감상을 연다" 였다.
   * 그대로 두면 마음 이야기가 반 전체에 그대로 걸린다.
   *
   * 학생 화면의 감상 탭, 교사 대시보드의 감상 단추, 감상 API 가 모두 이 값을 본다.
   */
  galleryEnabled?: boolean;
  /**
   * 동료 검토 필수 2편의 배정 방식 (기본 "cyclic" = 학번순 순환).
   *
   * "random" 을 켜면 제출자 순서를 세션마다 한 번 결정적으로 섞은 뒤 순환을 얹는다 —
   * 여러 반이 섞인 분반에서 학번순으로 같은 반끼리 몰리는 것을 푼다 (PeerAssignMode 참조).
   * 안 적으면 "cyclic" 이라 기존 차시 동작은 완전히 그대로다. gallery 라우트가 이 값을 읽어
   * assignPeers 에 넘긴다.
   */
  peerAssign?: PeerAssignMode;
  /**
   * 필수 배정 편수 (안 적으면 2).
   *
   * 지금까지의 동료 검토는 **필수 2편 + 자유 선택 1편 = 3편**이었다. 자유 선택을 없애고
   * 배정만으로 3편을 채우려면(인간과 인공지능 5차시) 이 값을 3 으로 올린다. 배정은 "내 뒤
   * N명" 순환이라, 제출자가 N+1명 이상이면 모든 작품이 정확히 N번씩 배정된다
   * (gallery.ts 의 assignPeers). 안 올린 차시는 2 그대로다.
   */
  peerCount?: number;
  /**
   * 배정된 작품만 감상에 노출한다 (안 적으면 false = 지금처럼 전체 + 배정 표시).
   *
   * true 면 서버가 **배정된 편만** 내려보내고(나머지는 목록에 없음), 화면은 자유 선택·필터·
   * 전체 둘러보기를 감춘다. 자유 선택 없이 배정된 N편만 검토하는 차시(5차시)에서 켠다.
   * 배정 외 작품이 화면·응답 어디에도 없어야 하므로 **거르는 곳은 서버**다(gallery 라우트).
   */
  galleryAssignedOnly?: boolean;
  /**
   * 37차: galleryAssignedOnly 와 함께 켜면 꼭 보기 아래에 같은 반 나머지 게임(코드를 낸 것)도
   * 함께 내려보낸다. 꼭 보기가 앞, 나머지는 학생마다 섞인 차례. 만든 사람은 그대로 익명이다.
   */
  galleryShowMore?: boolean;
  /**
   * 38차: 감상 목록을 **우리 반 대표 후보 게임**(gameVoteResults 의 selected)으로만 좁힌다.
   * 피드백이 적은 게임부터 보여 주고, 아직 내가 시험하지 않은 것 중 가장 적게 받은 게임(peerCount 편)을
   * 꼭 보기로 둔다. 카드마다 받은 피드백 수(reviews)를 싣는다.
   */
  galleryVoteCandidates?: boolean;
  /** 감상 목록 위에 띄우는 짧은 안내 (38차, 3줄 이내). 갤러리 API 가 그대로 싣는다. 없으면 안 띄움 */
  galleryIntro?: string;
  /**
   * 갤러리 카드에 **작성자 실명을 붙인다** (기본값 없음 = 익명).
   *
   * 갤러리는 원래 익명이다 — gallery 라우트가 친구 카드의 author 를 "" 로 두고
   * gallery-view 는 이름을 안 그린다 (그림 못 그렸다고 생각하는 학생이 이름 붙는 것을
   * 민망해해서 뺐다, PRD 3.5). 이 값이 true 인 세션에서만 서버가 displayName 으로 author 를
   * 채우고 화면이 그 이름을 그린다.
   *
   * **오직 이 값을 켠 세션만 실명이다.** 감정 글을 쓰는 다른 마음 톡톡 차시·정보·인간과AI
   * 갤러리는 이 값이 없으니 그대로 익명이다. 실명은 "이름"만 더할 뿐, 친구에게 나가는 답
   * 칸(galleryAnswerKeys)을 넓히지 않는다. 위기 신호 필터(checkCrisis)도 그대로 걸린다.
   */
  galleryShowNames?: boolean;
  /**
   * 감상 카드에 이름 대신 **학번만** 붙인다 (36차 「업그레이드 by 학번」, 교사 요청).
   * galleryShowNames 가 켜져 있으면 그쪽(이름)이 먼저다.
   */
  galleryShowStudentId?: boolean;
  /**
   * 감상 카드의 게임 이름 칸 (37차). 학생이 이름을 안 적었으면 서버가 이 칸에 「게임 N」을 채워
   * 익명 감상·투표에서 같은 번호로 부른다 (game-vote.ts 의 gameNumbers).
   */
  galleryNumberKey?: string;
  /**
   * 38차 대표 게임(galleryVoteCandidates)에서 꼭 보기 배정을 끄고 전체를 한 목록으로 (12/11 교사).
   * 차례는 「고쳐짐」 먼저, 그다음 반 순서·37차 득표 순위. 37차 등 다른 차시는 안 켠다.
   */
  galleryNoAssign?: boolean;
  /**
   * 39차 반대항전(12/16 교사: "반별로 구분하지 말고 랜덤으로 섞어서"): 대표 게임 차시(galleryVoteCandidates)에서
   * 1~4반 대표 게임 전체를 한 목록으로. 차례는 학생마다 고정된 무작위(학번 씨앗), 반 표시는 뺀다.
   */
  galleryAllClasses?: boolean;
  /** 39차 반대항전(12/16 교사: "게임하고 나서 피드백 쓰는 칸은 삭제, 반응도 삭제"): 게임 보기 창에 피드백 칸·반응 단추를 안 띄운다. 점수 자동 저장은 그대로 */
  galleryNoFeedback?: boolean;
  /** 40차(12/16 교사 구상): 학급연합 목록(galleryAllClasses)에서 그 학생이 아직 안 해 본 게임(연 기록·점수 없음)을 위로. 그 안은 학생별 고정 무작위 */
  galleryUnplayedFirst?: boolean;
  /**
   * 받은 피드백에 **쓴 사람(반·번호·이름)을 보인다** (37차 교사 결정: 욕설 막기).
   * 만든 사람은 그대로 익명이다. 기본(없음)은 지금까지처럼 "친구".
   */
  feedbackShowAuthor?: boolean;
  /** 피드백 칸 위에 붙일 한 줄 안내 (37차 "내 이름이 함께 보여요") */
  feedbackNotice?: string;
  /** 우리 반 대표 게임 투표 설정 (37차, game_vote · game_vote_result 칸이 읽는다) */
  gameVote?: GameVoteConfig;
  /**
   * 모든 게임 해 보기와 투표 설정 (41차). **학생 lesson DTO 에 싣지 않는다** - 화면은 /api/student/explore 가
   * 필요한 값만 준다(게임 코드 활동 통 이름·뺄 게임 같은 교사 값이 새지 않게).
   */
  exploreVote?: ExploreVoteConfig;
  /** 2차 반대항전 설정 (42차). exploreVote 처럼 학생 lesson DTO 에 싣지 않는다 - 화면은 /api/student/contest-round 가 준다 */
  contestRound?: ContestRoundConfig;
  /**
   * 친구에게 보여줄 **답 칸을 딱 집어 정한다.** 안 적으면 지금까지처럼 전부 보인다.
   *
   * 감상 화면은 활동지 답을 통째로 카드에 싣는다. 감정을 쓰는 차시에서 그대로 열면
   * 감정 낱말만 나누려던 것이 경험 글·AI 비교·성찰까지 통째로 반 전체에 걸린다.
   *
   * **거르는 곳은 서버다** (gallery 라우트의 toCard). 화면에서 고르면 안 보일 뿐
   * 응답에는 실려 있어서, 개발자 도구를 여는 학생 하나면 다 읽힌다.
   */
  galleryAnswerKeys?: string[];
  /**
   * 감상 카드에 함께 띄우는 답 칸의 **짧은 이름표**(key → 이름표).
   *
   * 기본 감상 카드는 골라 둔 칸을 이름표 없이 값만 세운다(감정 낱말처럼 값이 곧 읽히는
   * 활동을 위한 것 — gallery-view 의 summaryOf). 하지만 서로 앱을 **검토**하는 활동에서는
   * "누구의 불편 · … / 기능 · …" 처럼 이름표가 있어야 무엇을 보는지 바로 읽힌다. 여기에
   * 넣은 키만 "이름표 · 값" 으로 뜨고, 없는 키·없는 차시는 지금까지처럼 값만 뜬다(회귀 없음).
   */
  galleryAnswerLabels?: Record<string, string>;
  /**
   * '감상 전용' 단계로 만든다 — gallery 단계에서 그림/활동지 탭 없이 **순수 감상 화면**만 띄운다.
   *
   * 기본(없음/false)은 지금까지 그대로 — gallery 단계에서도 그림·활동지 탭이 함께 뜬다.
   * true 면 gallery 단계에 한해 탭 줄을 숨기고 감상(보기+반응+댓글)만 보여준다. 그리기가
   * 있는 차시(마음 톡톡 3회기의 힐링 스페이스)라도 '지난 차시 캐릭터 감상' 단계에는 탭이
   * 없어야 해서 둔 플래그다. 다른 작업 단계(draw·wrapheal 등)에는 영향이 없다(gallery 단계만).
   */
  galleryOnly?: boolean;
  /**
   * 회고 뒤 그리기(wrapheal) 단계에서 학생들이 그린 그림을 **서로 익명 감상**하게 연다.
   *
   * 기본(없음/false)은 지금까지 그대로 — wrapheal 엔 감상 탭이 없다(자기 공간을 그리는
   * 자리라 서로 볼 것이 아니라는 기존 설계). true 면 wrapheal 에 한해 감상 탭을 띄우고,
   * 서버 갤러리는 **그림(strokes)만** 익명으로 싣는다(allowKeys 를 비워 heal_*·plan_* 등
   * 글이 카드에 안 나간다). 이미지 반응·댓글은 그대로. gallery 단계(캐릭터 감상)와는
   * 서버가 session.phase 로 분기해 간섭하지 않는다. 마음 톡톡 3회기 힐링 스페이스용(opt-in).
   */
  healingGallery?: boolean;
  /**
   * 감상 화면에서 부르는 말. 안 적으면 그림이 있으면 "작품", 없으면 "활동지".
   *
   * 감정을 나누는 활동에 "친구 활동지" 라고 하면 서로 숙제 검사하는 것처럼 읽힌다.
   * "이야기" 로 두면 "친구 이야기 (21)" 이 되어 무엇을 보러 가는지가 그대로 읽힌다.
   */
  galleryNoun?: string;
  /**
   * 왼쪽 활동지 탭의 이름. 안 적으면 "활동지 쓰기"(그림 차시는 "내 그림 설명하기").
   *
   * 감상 탭이 galleryNoun 으로 "노래 감상" 이 되듯, 활동지 탭도 활동에 맞는 이름을 줄 수
   * 있다. 4회기는 활동지가 노래를 만드는 자리라 "노래 생성하기" 로 둔다. 이 값이 없는
   * 다른 세션·과목은 그대로 "활동지 쓰기" — 전역 라벨을 건드리지 않는다 (lesson/page.tsx).
   */
  worksheetTabLabel?: string;
  /**
   * 감상 탭의 이름. 안 적으면 "{galleryNoun} 감상"(예: "작품 감상" · "앱 감상").
   *
   * 서로 보고 **검토·수정**하는 활동에서는 "감상" 이 안 맞아, "앱 검토" 처럼 통째로 바꾼다.
   * 이 값이 없는 다른 세션·과목은 그대로 "…감상" — 전역 라벨을 건드리지 않는다 (lesson/page.tsx).
   */
  galleryTabLabel?: string;
  /**
   * 릴레이 그림(relay_draw)에서 **학생 화면의 모둠원 이름을 숨긴다.** 켜면 순서·현재 차례를
   * 이름 대신 "N번째(친구)" 로만 보여줘, 누가 그렸는지 모르는 추리 재미 + 부담을 줄인다.
   *
   * 표시만 익명화한다 — 턴 로테이션·이어 그리기·제출·건너뛰기·공개 동작은 그대로다. 본인
   * 차례 하이라이트(isMyTurn)도 그대로라 자기 차례는 안다. 익명일 때는 학생 응답(route)에
   * 아예 실명을 싣지 않아(순서 라벨로 치환), 개발자 도구를 열어도 이름이 새지 않는다.
   *
   * 교사 대시보드 릴레이 패널은 관리를 위해 **실명을 그대로 본다**(이 플래그의 영향 없음).
   * 안 적으면(기본) 지금까지처럼 학생 화면에도 실명이 보인다 — 회귀 없음.
   */
  relayAnonymous?: boolean;
  /**
   * 릴레이 그림(relay_draw)에서 **한 사람의 차례 제한 시간(초).** 켜면 내 차례에 카운트다운이
   * 보이고, 0초가 되면 지금 캔버스를 자동 제출해 다음 사람으로 넘어간다(게임이 멈추지 않게).
   * 학생이 그 전에 수동 제출하면 그대로 다음으로. 타이머는 내 차례일 때만 클라이언트에서 돈다.
   *
   * 없거나 0이면 **시간 제한 없음**(기존 동작 — 회귀 없음). 교사가 15~20초로 쉽게 조절한다.
   */
  relayTurnSeconds?: number;
  /**
   * 지난 차시에 쓴 답을 활동지 위에 읽기 전용으로 띄운다.
   *
   * 5차시는 "내 희망 직업" 에서 출발하는데, 그 답은 이미 4차시에 적었다. 다시 쓰라고 하면
   * 그 자리에서 막히는 학생이 나온다 — 진로가 없어서가 아니라 지난주에 겨우 정한 것을
   * 또 떠올려야 해서다. 옆에 띄워 두면 그냥 이어 쓴다.
   *
   * 리허설에서는 리허설 쪽 기록을 본다 (진짜 기록과 섞이지 않게, gallery.ts 참조).
   */
  carryOver?: {
    /** 어느 활동에서 가져올지. 4차시는 future-job */
    activityId: string;
    heading: string;
    fields: { key: string; label: string }[];
  };
  /**
   * 친구 것을 보고 남기는 두 칸의 질문.
   *
   * 기본값은 그림을 전제로 한다("이 그림에 어떤 기술이 쓰였을까요"). 4차시처럼 글만 쓰는
   * 활동에서는 그대로 두면 답할 수가 없다 — 볼 그림이 없다.
   *
   * 두 칸의 성격은 유지한다. 첫 칸은 **자세히 들여다봐야 답할 수 있는 것**을 묻고,
   * 둘째 칸은 작성자에게 던지는 질문이다. 칭찬이나 평가가 오가면 서열이 생긴다.
   */
  feedbackPrompts?: {
    /**
     * 38차 「좋았던 점」 칸. 있으면 맨 앞에 뜨고 반드시 채워야 남길 수 있다(악플 막기 -
     * 좋은 점을 먼저 찾고 나서 오류·개선점을 쓴다). 없으면 지금까지처럼 두 칸.
     */
    good?: { label: string; placeholder: string };
    found: { label: string; placeholder: string };
    question: { label: string; placeholder: string };
  };
  /**
   * 검토 직전에 자기 앱 소개 문구를 **최종 수정**하게 하는 팝업.
   *
   * 차시를 지나며 기획이 바뀌어, 검토 카드에 뜨는 소개 문구(누구의 불편·한 줄 소개·기능)가
   * 지금 생각과 다른 학생이 많다. 그래서 검토를 시작할 때(phases) 자기 소개 칸을 프리필한
   * 편집 모달로 띄워, 고치거나 그대로 두고 내면 그 값이 곧 검토 카드에 반영되게 한다.
   *
   * fields 의 key 는 이미 answers 에 있는 앱 기획 칸을 그대로 가리킨다 — 팝업이 **같은 키를
   * 덮어쓰므로** galleryAnswerKeys 를 바꿀 필요가 없고, 카드가 자동으로 최종본을 보여준다.
   * 저장은 전용 라우트(review-desc)가 이 화이트리스트 key 만 받아 병합한다.
   *
   *  · enabled : 켤지. 없거나 false 면 팝업이 아예 안 뜬다(다른 차시·과목 무영향).
   *  · phases  : 어느 단계에서 뜰지 (예: ["grill","gallery"]). 없으면 active 동안 항상.
   *  · fields  : 편집할 칸들. multiline 은 textarea, maxLength 로 저장 시 자른다.
   */
  reviewDescribe?: {
    enabled?: boolean;
    phases?: LessonPhase[];
    fields: { key: string; label: string; maxLength?: number; multiline?: boolean }[];
  };
  /**
   * 포트폴리오(지난 회기 돌아보기)를 연다 — 마음 톡톡 8회기(마지막) 성찰.
   *
   * 켜면 wrapmap(지난 8주 돌아보기) 단계에서 **학생 본인의** 지난 활동/작품과 회기별 기분
   * 추이를 읽기 전용으로 띄운다(/api/student/portfolio 가 이 학생 것만 모은다).
   *
   * ★ 프라이버시: 철저히 본인 것만. 친구에게 안 나가고(갤러리 무관), AI 전송도 없다.
   * 지난 회기 통(mt-2026-2/3/5/6/7)에서 리허설 꼬리표(__rehearsal)는 걸러 낸다.
   */
  portfolio?: boolean;
  /**
   * 돌아보기에 띄울 수업 목록(통별 이름·순서). 적으면 **자기 분반이 실제로 한 수업**만 이 이름으로 띄운다.
   * 안 적으면 지금까지처럼 회기 번호로 이름을 붙인다 (마음 톡톡 목2기는 회기 번호와 수업 순서가 다르다).
   */
  portfolioSections?: {
    activityId: string;
    heading: string;
    subhead: string;
    /** 묶음 요약 카드 (정보 43차, 12/24 교사): 언제, 왜 했나, 배운 것. 같은 heading 중 처음 것만 쓴다 */
    summary?: { when: string; purpose: string; learned: string };
  }[];
  /**
   * 돌아보기·마음일기가 모을 범위 (12/24 정보 성찰 차시). 없으면 마음 톡톡 세션만 (예전 그대로).
   * "regular" 는 정보 정규 반 세션: portfolioSections 의 통만 모으고, 코드·게임 HTML 칸은 빼고,
   * 마음일기는 그 묶음(heading)별 평균으로 그린다 (lib/portfolio-scope.ts). 서버만 읽는다.
   */
  portfolioScope?: "regular";
  /**
   * 돌아보기를 묶음마다 한 단계로 (정보 43차, 12/24 교사). 단계 → portfolioSections 의 heading.
   * 그 단계에서는 그 묶음의 산출물만 보인다. 적은 단계만 교사 단추에 뜬다.
   */
  portfolioSteps?: Partial<Record<LessonPhase, string>>;
  /** 마음일기(mooddiary) 단계에 「나의 정보 일기」를 띄운다 (정보 12/28). moodReport 도 함께 켠다 */
  infoDiary?: boolean;
  /** 성찰(reflection) 단계 맨 위 「선생님이 보내는 편지」 카드 (정보 12/28). 교사가 데이터로 고친다 */
  teacherLetter?: string;
  /**
   * 마음일기(마음 체크인 리포트) 단계를 연다 — 마음 톡톡 8회기(마지막).
   *
   * 켜면 mooddiary 단계에서 **학생 본인의** 회기별 마음 체크인(mood)을 모아 계산·시각화한
   * 리포트를 읽기 전용으로 띄운다(/api/student/mood-report → MoodReportView). 회기별 기분
   * 추이 그래프·평균·가장 많이 고른 기분 같은 계산은 서버가 하고, 따뜻한 한두 문장 총평만
   * Gemini 로 받는다(실패하면 계산 리포트만 보여 준다).
   *
   * ★ 프라이버시: 철저히 본인 것만. Gemini 로는 기분 라벨·valence/arousal·회기 번호만 보낸다 —
   * 학번·이름·기분 이유(moodEntries.reason)는 보내지 않는다. 위기 신호는 호출 전 checkCrisis 로 멈춘다.
   */
  moodReport?: boolean;
}

/** 출처 두 칸의 기본 예시. 차시가 따로 정하지 않으면 이것을 쓴다 (그림 활동 기준) */
export const DEFAULT_SOURCE_HINTS = {
  site: "예) 나무위키 — 자율주행",
  ai: "예) 챗지피티 — 2040년 병원은 어떻게 바뀔까?",
} as const;

/** 그림 활동의 기본 질문. 차시가 따로 정하지 않으면 이것을 쓴다 */
export const DEFAULT_FEEDBACK_PROMPTS = {
  found: {
    label: "이 그림에 어떤 기술이 쓰였을까요? 맞혀 보세요",
    placeholder: "예) 천장에 달린 배달 드론인 것 같아요",
  },
  question: {
    label: "그림을 그린 친구에게 물어보고 싶은 것",
    placeholder: "예) 비 오는 날에도 날 수 있나요?",
  },
} as const;

/** 명렬표. 문서 ID = 학번 문자열 (예: "10101") */
export interface Student {
  studentId: string;
  name: string;
  classNo: ClassNo;
  /** 반 안에서의 번호. 임시 학생은 91~99 */
  number: number;
  /** 명렬표에 없어 임시 번호로 진입한 학생 (전입·오류) */
  temporary: boolean;
  /** 임시 학생을 실제 학번에 연결했을 때 그 학번 */
  linkedStudentId?: string;
  createdAt: number;
}

/**
 * 진도 체크 팝업 설정 (도우미 선발용 속도 체크).
 *
 * 수업 시작(startedAt) 기준으로 정해진 분에 학생 전체 화면에 팝업을 띄워 "지금 어느
 * 단계 몇 번째 미션인지" 기록하게 한다. 교사 대시보드가 시각별 스냅샷을 본다.
 *
 * 어떤 차시든 plan 에 이 값을 넣으면 켜진다. 없으면 팝업이 아예 안 뜬다(기존 차시 무영향).
 */
export interface ProgressChecks {
  /** 수업 시작 후 팝업을 띄울 분 마크들 (예: [20, 30, 40]) */
  minutes: number[];
  /** 학생이 고를 단계 라벨 (예: ["① 이상한 숲", "② 이상한 티파티"]) */
  stages: string[];
}

/**
 * 보상 게임 — 활동을 마친 학생에게 성찰 단계에서 상으로 주는 게임.
 *
 * 성찰 '제출하기' 를 누를 때, requires 의 활동지 칸이 **모두 채워져 있어야** 게임이 열린다.
 * 하나라도 비어 있으면 그 단계(phase)로 바로 갈 수 있는 안내를 띄운다. 17차: 구현 1·2·3단계
 * 제출을 다 해야 게임이 열린다.
 */
export interface RewardGame {
  heading?: string;
  body?: string;
  /** 보상으로 띄울 게임 iframe 주소 (단일 게임). games 가 있으면 그쪽을 쓴다. */
  url?: string;
  /**
   * 여러 게임을 '고르기 카드' 로 보여줄 목록 (22차 — 그동안 한 게임 모두 고르기).
   * 있으면 iframe 하나 대신 카드 그리드(각 게임 새 탭 링크)로 뜬다.
   */
  games?: { label: string; url: string; hint?: string }[];
  /**
   * false 면 성찰을 쓰지 않아도 '제출하고 게임하기' 버튼이 눌리고 바로 게임이 열린다 (기본: true).
   * 22차는 '오늘은 검사하지 않습니다' — 성찰 입력·requires 검사 없이 상으로 게임을 연다.
   */
  requireReflection?: boolean;
  /**
   * 이 활동지 칸들이 모두 '통과' 해야 게임이 열린다 (label·phase 는 누락 안내·이동용).
   * 기본은 AI 채점 통과(feedback.verdict==="good") 로 본다. `submitted:true` 면 **제출(비어있지 않음)**
   * 만 본다 — 공유 링크 제출칸(23차 mb_share_link) 처럼 AI 채점이 없는 칸에 쓴다.
   */
  requires?: { key: string; label: string; phase: LessonPhase; submitted?: boolean }[];
}

/** 수업 내용. 반과 무관하게 한 번만 등록해 4반에 공용으로 쓴다. */
export interface LessonPlan {
  id: string;
  lessonNo: number;
  title: string;
  moodCheckEnabled: boolean;
  /**
   * 대기 시간에 띄우는 미니게임.
   *
   * 태블릿이 늦게 켜지거나 주소를 잘못 쳐서 학생마다 도착 시각이 5분씩 벌어진다.
   * 먼저 온 학생의 그 시간을 그냥 버리지 않으려는 것이다.
   */
  game: PhaseContent;
  /** 수업을 시작할 때 띄우는 "방금 그 게임의 원리" 팝업. 게임으로만 끝나지 않게 한다. */
  gameExplainer: PhaseContent;
  /** 보상 게임 — 성찰 단계에서 활동을 마친 학생에게 상으로 준다 (17차) */
  rewardGame?: RewardGame;
  progress: PhaseContent;
  assessment: PhaseContent;
  video: PhaseContent;
  /**
   * 영상을 보는 동안 화면에 띄울 "생각할 것".
   *
   * 안 적으면 성찰 질문을 그대로 띄운다 — 영상 직후에 성찰을 쓰는 차시(정보과 2차시)는
   * 그게 맞다. 하지만 영상이 **수업 맨 앞**에 오는 차시에서는 어긋난다.
   * 마음 톡톡은 영상이 첫 활동인데 성찰(마음일기)은 90분 뒤라, 시작하자마자
   * "지금 내 기분은 어떤가요?" 가 세 개나 떠서 학생이 지금 답해야 하는 줄 안다.
   */
  videoPrompts?: string[];
  /** 성찰 질문. 학생은 각 질문에 따로 답한다. */
  reflectionQuestions: string[];
  /**
   * 성찰 화면에 함께 띄울 그림 (public 기준 경로).
   *
   * 9차시 성찰이 "개인정보 보호 방안" 을 묻는데, 학생이 방안을 떠올릴 재료로 실천 수칙
   * 그림을 옆에 둔다. 문항 위에 읽기 전용으로 붙는다.
   */
  reflectionImage?: string;
  /** 다른 학생의 성찰 글을 볼 수 있는지. 기본값 false (PRD 3.4) */
  reflectionPublic: boolean;
  /**
   * 성찰 답을 학번별 공유 답안 문서(artifacts/활동ID__학번)의 이 키에도 한 벌 저장한다.
   *
   * 성찰은 원래 reflections/{세션}__{학번} 에만 남아서, 다음 차시 활동지가 echoKeys 로 다시
   * 보여 줄 수 없다. 32차 성찰("해결하고 싶은 학교생활 속 불편")을 33차 수행평가 첫 단계에서 다시
   * 보여 주려고 둔다. 서버(성찰 저장 API)가 세션 문서에서 직접 읽으므로 학생 DTO 엔 안 실어도 된다.
   * 없으면 예전과 똑같다.
   */
  reflectionAnswerKey?: string;
  /** 이 차시에서만 쓰는 단계 이름 (4차시 진도 안내 → AI 직업 관상 체험) */
  phaseLabels?: Partial<Record<LessonPhase, string>>;
  /**
   * 이 차시에서만 교사 대시보드 단계 버튼의 순서를 바꾼다.
   *
   * 버튼은 각자 자기 phase 를 바로 지정하므로 순서는 화면 표시일 뿐이다(동작과 무관).
   * 여기 적힌 단계가 이 순서로 먼저 오고, 안 적은 단계는 LESSON_PHASES 순서로 뒤에 붙는다.
   * 마음 톡톡 5회기가 착시 영상(video)을 토끼/오리(assessment) 앞에 두려고 쓴다.
   */
  phaseOrder?: LessonPhase[];
  /** 교사 단계 단추를 phaseOrder 단계(+마침)만 띄운다. 기본 이름 단추가 남지 않게 (38차, 12/11) */
  strictPhaseOrder?: boolean;
  /** 라이브 발표 진행을 띄우는 단계 (hai7 은 grill). 세션 스냅샷으로도 실린다 */
  presentationPhase?: LessonPhase;
  /**
   * 라이브 발표에서 "발표자 자료 열기" 버튼이 **무엇을 먼저 여는가** (교사 대시보드 전용).
   *
   *  - "slides"(기본·안 적으면 이것) — 슬라이드(slides_url) 우선, 없으면 앱(build_url)로 폴백.
   *    7차(발표 파트 1)가 이 동작이다 — 플래그를 안 두면 지금 그대로다.
   *  - "app" — **앱(build_url) 우선**("앱 열기")에 슬라이드(slides_url)는 "슬라이드 열기(백업)"
   *    보조 버튼으로. 8차(발표 파트 2)가 앱 라이브 시연이라 이 값을 쓴다.
   *
   * 링크 자체는 학생과 동기화되는 presenters 에 넣지 않고 교사 전용 경로로만 가져온다(프라이버시).
   */
  presentPrimary?: "app" | "slides";
  /** 이 차시에서만 이탈을 세지 않을 단계 */
  focusExempt?: LessonPhase[];
  /**
   * 이 차시를 열 때 「되돌아가기」를 켜 둘지. 기본 꺼짐.
   *
   * 교사가 대시보드에서 언제든 껐다 켤 수 있는 값인데, 처음부터 켜져 있어야 하는
   * 차시가 있다 — 「인간과 인공지능」 3차시는 40분 내내 캔바를 드나들어서, 돌아왔을 때
   * 링크를 넣을 칸으로 못 가면 활동 자체가 막힌다. 수업 중에 토글을 기억하게 하는 것은
   * 잊어버리기 좋은 자리다.
   */
  freeNavigation?: boolean;
  /**
   * "다 했어요 - 선생님께 알리기" 제출 버튼을 숨긴다 (24차부터). 기본 false=기존대로 보인다.
   * 제출·통과·보상이 없고 입력이 자동저장되는 차시(예: 24차 LED 애니메이터)만 켠다. 전역으로
   * 지우면 안 된다 — 이 버튼은 수행평가 통과·DonePortal·보상 게이트의 방아쇠다.
   */
  hideDoneButton?: boolean;
  /** 진도 체크 팝업 설정 (도우미 선발 속도 체크). 없으면 팝업 없음 (ProgressChecks) */
  progressChecks?: ProgressChecks;
  /**
   * 이 차시를 여는 단위. 선택과목처럼 반이 아니라 **분반**으로 여는 경우에만 적는다.
   *
   * 「인간과 인공지능」은 화요일 1기 · 화요일 2기 · 목요일 1기 · 목요일 2기 넷으로
   * 나뉘고, 각 분반에 여러 반 학생이 섞여 있다. 수업을 열 때 "1반~4반" 을 고르라고 하면
   * 고를 것이 없다.
   *
   * `classNo` 는 화면에 보이지 않는 **데이터 통 번호**다. 출석·작품·감정이 전부 이
   * 값으로 묶이므로 분반마다 다른 값을 줘야 한다 — 같은 값을 주면 화요일 1기가
   * 목요일 2기 작품을 보게 된다.
   */
  groups?: { key: string; label: string; classNo: ClassNo }[];
  /** 타임머신 퀴즈. 없는 차시가 대부분이라 선택 항목 */
  quiz?: QuizContent;
  /** 그리기 활동. 2·3차시가 같은 activityId 를 공유한다 */
  activity?: ActivityContent;
  createdAt: number;
  updatedAt: number;
}

/**
 * 언제 어느 반에서 하는지. 시간표에서 자동 생성된다.
 *
 * 스냅샷 필드(slideUrl/reflectionQuestion/...)는 세션 생성 시 lessonPlan에서 복사한다.
 * 교사가 1반 수업 후 lessonPlan을 고쳐도 이미 끝난 세션의 기록은 소급 변경되지 않는다.
 */
export interface ClassSession {
  id: string;
  lessonPlanId: string;
  /**
   * 이 수업이 묶이는 반.
   *
   * 학생의 소속 반이기도 하고 수업의 단위이기도 했다. 선택과목이 생기면서 둘이 갈라진다 —
   * 여러 반에서 온 학생이 한 수업에 앉는다. 그때는 groupKey 를 쓴다.
   *
   * 값 자체는 그대로 둔다. 출석·작품·감정이 전부 이 값으로 묶여 있어서, 여기를 건드리면
   * 운영 중인 정보과가 멈춘다. 선택과목 수업도 반 하나를 골라 적어 두고, 그 값으로 묶는다.
   */
  classNo: ClassNo;
  /**
   * 반이 섞인 수업인지. 선택과목처럼 여러 반 학생이 한자리에 앉는 경우에만 적는다.
   *
   * 이 값이 있으면 학번의 반과 수업의 반이 달라도 들어올 수 있다. 없으면 지금까지처럼
   * 반이 맞아야 한다 — 다른 반 코드를 알아내도 소용없게 하는 장치다 (PRD 3.1).
   *
   * **세션 문서 ID 는 바꾸지 않는다.** 계획서에는 `날짜__교시__groupKey` 로 바꾸자고
   * 되어 있는데, 그러면 운영 중인 정보과 문서를 전부 옮겨야 한다. 반이 섞인 수업에
   * 필요한 것은 "반 검사를 건너뛰는 것" 하나뿐이라, 필드만 얹는다.
   */
  groupKey?: string;
  /**
   * 반이 섞인 보충 세션(수행평가 보충, open-pa-retest)처럼 원래 반의 활동 통을 그대로 쓰는 명단 세션.
   * 켜면 작품 목록·감상을 classNo 가 아니라 명단(enrollments)과 이 세션 출석으로 좁힌다.
   * 분반 수업(인간과AI·마음톡톡)은 자기 활동 통을 따로 쓰므로 켜지 않는다(기존 동작 그대로).
   */
  rosterOnly?: boolean;
  /**
   * 한 코드로 들어와 여러 활동 통(part)을 오가는 보충 세션 (수행평가1 보충: 리포트 ① + 2부).
   * 세션 하나에는 활동 통이 하나뿐이라 part 마다 세션 문서를 두고, 학생은 화면 위 단추로 오간다
   * (/api/student/switch-part 가 학생 쿠키의 세션을 바꾼다). 코드는 첫 part 에만 있다.
   * roster 는 그 part 를 해야 하는 학번 - 없는 학생에게는 「해당 없음」 으로 안내한다.
   */
  partSessions?: { sessionId: string; label: string; roster: string[] }[];
  /**
   * 이 수업 전에 이미 통과한 학번 (12/2 35차: 지난 차시에 선생님이 「고생하셨습니다」를 준 학생).
   * 들어오면 학생 화면에 「이미 통과」 카드와 게임 모음 단추가 뜨고, 대시보드 단계 검토 보드에서
   * 바로 「통과」 묶음에 선다(입장할 때 출석에 통과를 적는다 - student/confirm).
   */
  prePassed?: string[];
  /** 수업 종료 직전 단계 - 종료했던 수업을 다시 시작하면 이 단계로 돌아간다 (db.ts setSessionStatus) */
  phaseBeforeEnd?: LessonPhase;
  /**
   * 화면에 쓸 분반 이름 ("화요일 1기").
   *
   * 차시 계획에서 찾아 쓸 수도 있지만, 그러면 수업 목록을 그릴 때마다 계획 문서를
   * 함께 읽어야 한다. 세션에 적어 두면 읽기가 늘지 않고, 계획이 나중에 바뀌어도
   * 그 수업이 실제로 무엇이었는지가 남는다 (PRD 5.1 과 같은 이유).
   */
  groupLabel?: string;
  /** "2026-08-11" (KST 기준) */
  date: string;
  /** 교시 */
  period: number;
  /** 수업 코드. 숫자 2자리 문자열 (예: "47") */
  code: string;
  moodCheckEnabled: boolean;
  game: PhaseContent;
  gameExplainer: PhaseContent;
  /** 보상 게임 — 성찰 단계에서 활동을 마친 학생에게 상으로 준다 (17차) */
  rewardGame?: RewardGame;
  progress: PhaseContent;
  assessment: PhaseContent;
  video: PhaseContent;
  /** 영상 볼 때 띄울 "생각할 것". 없으면 성찰 질문을 쓴다 (LessonPlan 쪽 설명 참조) */
  videoPrompts?: string[];
  reflectionQuestions: string[];
  /** 성찰 화면에 함께 띄울 그림 (LessonPlan 쪽 설명 참조) */
  reflectionImage?: string;
  reflectionPublic: boolean;
  /** 성찰 답을 공유 답안 문서의 이 키에도 저장 (LessonPlan 쪽 설명 참조) */
  reflectionAnswerKey?: string;
  quiz?: QuizContent;
  activity?: ActivityContent;
  lessonNo: number;
  title: string;
  status: SessionStatus;
  /** 지금 학생 화면에 띄울 단계. 교사만 바꾼다. */
  phase: LessonPhase;
  /**
   * 퀴즈 진행 상태. 교사만 바꾼다.
   *
   * 세션 문서에 두는 이유: 학생 화면은 이미 세션을 폴링하고 있고 그 응답이 캐시된다.
   * 별도 컬렉션을 만들면 28명 × 4초짜리 새 폴링이 하나 더 생긴다 (PRD 10장 D2).
   */
  quizIndex?: number;
  /** 정답을 공개했는지 */
  quizRevealed?: boolean;
  /**
   * 의견형 문항의 응답 분포를 학생 화면에도 보이려고, 공개 시점에 서버가 집계해 넣어 둔다.
   *
   * index 는 (글로벌) 문항 번호. 교사가 그 문항을 「분포 공개」한 순간의 스냅샷이다 —
   * 학생 화면은 세션 폴링에서 이 값을 읽어 막대그래프를 그린다(별도 폴링 없음). 문항을
   * 옮기거나 공개를 끄면 서버가 지운다.
   */
  quizDist?: { index: number; counts: number[]; answered: number };
  /**
   * 「우리 학교 상점/벌점 규칙 만들기」 공동체 활동의 **학급 공용 산출물**.
   *
   * 교사가 「규칙 완성하기」를 누르면, 서버가 이 분반 전체 학생의 최종 규칙(rows)을 모아
   * Gemini 로 카테고리별로 묶고 중복을 정리한 하나의 표를 만들어 여기에 저장한다(개별 저자
   * 없음 — 통합 "우리 학교 규칙"). 교사 대시보드와 모든 학생 화면이 이 값을 읽어 같은 완성
   * 지면(표)을 본다. 개인 감정 글이 아니라 공동체 결과라 모두에게 보여도 된다
   * (rules-compile route · school-rules.ts · rules-result-panel).
   */
  rulesResult?: {
    table: { category: string; items: { item: string; type: string; score: string }[] }[];
    /** 몇 명의 규칙을 모았는지 (저자 신원은 담지 않는다) */
    count: number;
    at: number;
  };
  /**
   * 릴레이 그림(relay_draw) — 교사가 「공개」를 누르면 true. 그 전엔 각 모둠은 자기 그림만
   * 보고, true 가 되면 모든 모둠 완성 그림을 함께 본다(교사 신호 전엔 잠금).
   */
  relayReveal?: boolean;
  /**
   * 릴레이 그림 모둠 나누기 세대. 교사가 모둠을 (다시) 나눌 때마다 1 올라간다. 학생 제출이 다른
   * 세대 모둠으로 들어가는 것(옛 화면의 제출)을 막는 데 쓴다. 옛 세션에는 없다.
   */
  relayGeneration?: number;
  /**
   * 라이브 발표 진행 — quizIndex 와 같은 broadcast 패턴(교사만 쓰고 학생이 폴링으로 읽음).
   *
   * `presenters` 는 교사가 추첨한 발표 순서(학번·성명, 성명은 추첨 시점에 명단으로 조인해 박아 둔다 —
   * 학생 폴링마다 명단을 다시 읽지 않게). `presenterIndex` 는 지금 발표자: -1 이면 추첨은 됐지만
   * 아직 순서만 보여주는 상태, 0..n-1 이면 그 발표자 차례, n 이상이면 발표 종료.
   * `presentationPhase` 는 이 라이브 진행 화면을 띄우는 단계(hai7 은 grill). 이 단계에서 학생 화면은
   * 활동지 대신 "현재 발표자 + 그 발표자용 동료평가"만 뜬다.
   */
  presenters?: { studentId: string; name: string }[];
  presenterIndex?: number;
  presentationPhase?: LessonPhase;
  /** 발표자 자료 열기 버튼이 먼저 여는 것 ("app"=앱 우선, 기본 "slides"). LessonPlan 참조 */
  presentPrimary?: "app" | "slides";
  /**
   * 교사가 혼자 걸어보는 리허설 수업.
   *
   * 방과 후에 화면을 미리 확인하려면 "오늘 날짜에, 아직 안 끝난 교시" 인 수업이 있어야
   * 하는데 그런 시간이 없다. 그래서 이 표시가 붙은 수업은 교시 시각과 무관하게 열려 있다.
   *
   * 대신 "지금 하는 수업" 자동 선택에서는 빠진다. 지우는 것을 깜빡한 리허설 수업이
   * 다음 날 진짜 수업 대신 대시보드에 뜨면, 교사는 엉뚱한 반을 보며 수업을 진행하게 된다.
   */
  rehearsal?: boolean;
  /**
   * 교사 연수 시연용 수업.
   *
   * 참가자는 코드도 학번도 입력하지 않는다. `/demo` 링크를 누르면 서버가 빈 임시 번호를
   * 하나 배정한다 — 스무 명에게 번호를 불러 주다 보면 겹치고, 겹치면 한 문서에 둘이
   * 써서 그림이 서로 덮인다.
   *
   * 자리를 넉넉히 하려고 **다른 반 임시 번호까지 끌어 쓴다**(반당 90~99, 네 반이면 40).
   * 출석·그림에 적히는 반은 이 수업의 반으로 통일하므로, 작품 감상은 참가자 전체가
   * 서로 다 보인다.
   *
   * 반드시 리허설로 만든다 — 진짜 학생 기록과 완전히 분리된다.
   */
  demo?: boolean;
  /**
   * 성함 입장 (교사 연수 세션 전용, 기본 없음).
   *
   * 켜진 세션은 수업 코드 다음에 학번 대신 성함(별명 가능)을 받고, 서버가 임시 자리 풀(6반·7반 90~99)에서
   * 자리를 배정한다(/api/student/name-entry, name-entry.ts). 같은 이름이 다시 오면 같은 자리.
   * 이 값이 없는 세션(정규 수업 전부)은 학번 입장 경로(identify·confirm)를 그대로 쓴다.
   */
  nameEntry?: boolean;
  /**
   * 학생이 **지나온 단계로 되돌아갈 수 있는가** (기본 꺼짐).
   *
   * 다 같이 한 곳을 봐야 하는 구간이 있고 — 퀴즈 문항을 함께 읽을 때가 그렇다 —
   * 각자 속도로 보완해야 하는 구간이 있다. 앞의 것을 위해 학생 화면은 교사를 따라가는
   * 것이 기본이고(PRD 3.2), 이 값을 켜면 지나온 단계까지는 스스로 오갈 수 있다.
   *
   * **앞 단계로는 못 간다.** 아직 안 한 퀴즈를 미리 열어 보거나 남의 작품을 먼저
   * 들여다보면 수업을 끌고 갈 수가 없다.
   */
  freeNavigation?: boolean;
  /**
   * 피드백 교사 승인 후 공개 (38차). 켜면 교사가 승인한 피드백만 작품 주인에게 보인다.
   * 38차 열기 스크립트가 켠 채로 열고, 교사 대시보드 대표 후보 패널에서 켜고 끈다.
   */
  feedbackApproval?: boolean;
  /**
   * 혼자 하는 보충 세션(수행평가2 보충, 12/4)에서 처음 열리는 단계. freeNavigation 이 켜져 있을 때만 쓴다.
   *
   * 되돌아가기는 교사 단계(phase)까지만 열리므로, 보충은 phase 를 마지막 단계로 두어 모든 단계를
   * 열고, 학생 화면은 이 단계(보통 ①)에서 시작하게 한다. 없으면 지금처럼 phase 에서 시작한다.
   */
  freeStartPhase?: LessonPhase;
  /**
   * "다 했어요 - 선생님께 알리기" 제출 버튼을 숨긴다 (24차부터). 기본 false=기존대로 보인다.
   * 제출·통과·보상이 없고 입력이 자동저장되는 차시(예: 24차 LED 애니메이터)만 켠다. 전역으로
   * 지우면 안 된다 — 이 버튼은 수행평가 통과·DonePortal·보상 게이트의 방아쇠다.
   */
  hideDoneButton?: boolean;
  /**
   * 접속 직후 **앱 게시 링크 제출 모달**을 띄울 학번 목록 (기본 없음=아무에게도 안 뜸).
   *
   * 지난 차시에 링크를 못 냈거나 죽은 링크를 낸 학생만 교사가 콕 집어 넣는다. 이 배열에
   * 든 학번으로 로그인한 학생에게만 모달이 뜨고, 제출하면 그 학생 작품의 build_url 로
   * 저장된다(기존 /api/student/artifact 경로 재사용). 목록에 없거나 이 필드가 없는
   * 세션에서는 모달이 **아무것도 렌더하지 않는다** — 다른 수업·학생에 영향 0.
   */
  linkPromptStudentIds?: string[];
  /**
   * true 면 이 세션의 **모든 학생**에게 접속 직후 「내 앱 최종 확인」 팝업을 띄운다 (12/15).
   * 기록에서 찾은 최신 앱 링크를 보여 주고 [맞아요] / 새 링크 제출을 받는다. 응답은
   * 답 칸 app_confirm(ok/new), 링크는 build_url 에 저장된다. 링크가 없는 학생은 바로 제출 칸.
   */
  appLinkConfirm?: boolean;
  /** 라이브 발표 [추첨]에서 뺄 학번 (교사가 다음 시간 발표로 미리 고정, 12/15) */
  presentExcludeIds?: string[];
  /** 라이브 발표 [추첨]에서 접속해 있으면 맨 앞 순서를 줄 학번 (지난 시간에 미룬 학생) */
  presentFirstIds?: string[];
  /** 앱 링크가 다른 사람에게 안 열리는 학번 (12/16). 새 링크를 낼 때까지 팝업이 새 링크 칸으로 뜬다 */
  appLinkRecheckIds?: string[];
  /** 라이브 발표 [추첨]에서 절반이 아니라 접속한 남은 학생 전원을 뽑는다 (마지막 수업, 12/22) */
  presentDrawAll?: boolean;
  /** 라이브 발표 [추첨]에서 접속해 있으면 맨 끝 순서를 줄 학번 (12/22) */
  presentLastIds?: string[];
  /** 진도 체크 팝업 설정 (도우미 선발 속도 체크). 없으면 팝업 없음 (ProgressChecks) */
  progressChecks?: ProgressChecks;

  /**
   * 이 차시에서만 쓰는 단계 이름.
   *
   * 단계 칸은 열한 개로 고정인데 차시마다 쓰임이 다르다. 4차시는 "진도 안내" 칸에
   * AI 관상 체험을 실었다 — 교사 화면에 "진도 안내"로 뜨면 수업 중에 잘못 누른다.
   * 학생 화면에는 단계 이름이 뜨지 않으므로 교사 화면과 되돌아가기 줄에만 쓴다.
   */
  phaseLabels?: Partial<Record<LessonPhase, string>>;
  /**
   * 이 차시에서만 교사 대시보드 단계 버튼의 순서를 바꾼다.
   *
   * 버튼은 각자 자기 phase 를 바로 지정하므로 순서는 화면 표시일 뿐이다(동작과 무관).
   * 여기 적힌 단계가 이 순서로 먼저 오고, 안 적은 단계는 LESSON_PHASES 순서로 뒤에 붙는다.
   * 마음 톡톡 5회기가 착시 영상(video)을 토끼/오리(assessment) 앞에 두려고 쓴다.
   */
  phaseOrder?: LessonPhase[];
  /** 교사 단계 단추를 phaseOrder 단계(+마침)만 띄운다. 기본 이름 단추가 남지 않게 (38차, 12/11) */
  strictPhaseOrder?: boolean;

  /**
   * 이 차시에서만 이탈을 세지 않을 단계. 기본 제외(대기·영상·마침)에 더한다.
   *
   * 화면을 벗어나는 것이 활동 자체인 단계가 차시마다 다르게 생긴다 —
   * 4차시 AI 관상 체험은 새 창에서 카메라를 켠다.
   */
  focusExempt?: LessonPhase[];

  /**
   * 지난 차시 복습 화면을 만들어 둔 것 (없으면 null).
   *
   * 먼저 들어온 학생 한 명이 만들고 나머지는 그대로 받는다. 28명이 각자 지난 차시
   * 기록을 뒤지면 수업 한 번에 읽기가 2천 건이다. 자세한 사정은 review.ts 참조.
   */
  reviewCache?: unknown;
  /** 수업 직후 남기는 한 줄 회고. 다음 반 수업 전 개선 루프의 출발점 (PRD 5.1) */
  teacherNote: string;
  startedAt: number | null;
  endedAt: number | null;
  createdAt: number;
}

/** 출석. 인증 완료 시각으로 확정한다 (PRD 3.3 — 감정 응답 여부와 무관). */
export interface Attendance {
  id: string;
  studentId: string;
  sessionId: string;
  classNo: ClassNo;
  date: string;
  joinedAt: number;
  /**
   * 성함 입장 세션(nameEntry)에서 참가자가 적은 이름 (최대 20자). 정규 수업 출석에는 없다.
   * 대시보드가 명렬표 이름 대신 이것을 보여 준다(「임시 90번」 대신).
   */
  displayName?: string;
  /** 단계별 교사 검토(33차): 학생이 검토를 요청한 시각 · 선생님이 답한 시각 */
  stepReviewRequestedAt?: number;
  stepReviewedAt?: number;
  /** 선생님 마지막 답: good = 고생하셨습니다(통과) · revise = 수정해 주세요(반려) */
  stepVerdict?: "good" | "revise";
  /** 몇 번째 검토 요청인가 (대시보드 「N차 검토 요청」) */
  stepReviewCount?: number;

  /*
   * 이탈(집중 확인) 누적치.
   *
   * 별도 컬렉션을 만들지 않고 출석 문서에 얹는다. 대시보드 폴링은 이미 28명의 출석
   * 문서를 매회 읽으므로, 여기 얹으면 **읽기 증가가 정확히 0건**이다. 따로 두면
   * 폴링마다 28건이 더 붙어 D2(읽기량)를 정면으로 악화시킨다.
   *
   * 대가로 "몇 시 몇 분에 나갔는지" 목록은 남지 않는다. 이 기능의 용도는 "지금 누구를
   * 봐야 하나"이지 행동 로그 축적이 아니다.
   */
  /** 누적 이탈 시간(ms) */
  awayMs?: number;
  /** 10초 이상 에피소드 수 */
  awayCount?: number;
  /** 최장 1회 이탈(ms) */
  longestAwayMs?: number;
  /** 마지막 이탈 시각 */
  lastAwayAt?: number;

  /*
   * 감정 렌즈에서 위기 신호가 걸린 기록 (emotion-lens.ts 의 checkCrisis).
   *
   * 이탈 누적치와 같은 이유로 출석 문서에 얹는다 — 대시보드 폴링이 이미 이 문서를
   * 읽고 있어서 **추가 읽기가 0건**이다. 따로 컬렉션을 두면 폴링마다 22건이 더 붙는다.
   *
   * 여기에는 **시각과 횟수만** 둔다. 학생이 쓴 글은 절대 얹지 않는다 —
   * 원문은 활동지에 그대로 있고, 판단은 그것을 읽은 교사가 한다 (PRD 5.4).
   * 교사 화면에서만 쓴다. 교실 앞 공유 화면(/api/teacher/board)에는 내보내지 않는다.
   */
  /** 마지막으로 위기 신호가 걸린 시각 */
  careAlertAt?: number;
  /** 몇 번 걸렸는지 */
  careAlertCount?: number;

  /*
   * 수행평가 제출 단계와 교사 검토 대기 줄 (7차시).
   *
   * 이탈·위기 신호와 **같은 이유로 여기에 얹는다.** 대시보드가 이미 이 문서를 읽고
   * 있어서 추가 읽기가 0건이다. 대기 줄을 보려고 artifact 를 함께 읽으면 폴링마다
   * 28건이 붙어 한 교시에 무료 한도를 태운다.
   *
   * **기사 내용은 얹지 않는다.** 단계와 시각, 그리고 자기 점검 답 한 줄뿐이다.
   * 본문은 교사가 그 학생을 누를 때만 읽는다.
   */
  /** 0=미제출 1=1차 2=2차(교사 대기) 3=최종 */
  submitStage?: 0 | 1 | 2 | 3;
  /** 교사가 피드백을 보낸 시각. 대기 줄에서 빠지는 기준 */
  reviewedAt?: number;
  /**
   * 교사가 「통과」를 준 학생인가.
   *
   * 판정 자체는 작품에 있다(teacherFeedback.verdict). 그 사본을 여기 두는 이유는
   * 대시보드가 **이 문서를 이미 읽고 있어서** 통과 명단을 20초마다 갱신해도 읽기가
   * 0건 늘기 때문이다. 작품 스물여덟 편을 폴링하면 그것만으로 한 교시에 수천 건이 붙는다.
   *
   * 단계로는 못 가른다 — 학생이 스스로 낸 최종도 3차고, 통과로 올라간 것도 3차다.
   */
  passed?: boolean;
  /**
   * 2차 전 자기 점검 답.
   *
   * 대기 줄 **순서**를 정한다 — 스스로 "약한 것 같다" 고 고른 학생을 앞에 세운다.
   * 교사가 먼저 만나야 할 학생을 학생 자신이 알려 준 셈이다.
   */
  selfCheck?: string;

  /*
   * 활동지 진도 (교사 대시보드의 신호등).
   *
   * 이탈·위기 신호와 **같은 이유로 여기에 얹는다.** 대시보드는 5초마다 도는데, 진도를
   * 보려고 활동지 문서를 함께 읽으면 28명 × 12회/분 = 시간당 2만 건이라 하루 무료
   * 한도(5만)를 한 교시 반 만에 쓴다. 출석 문서는 이미 읽고 있어서 추가 읽기가 0건이다.
   *
   * **답 내용은 얹지 않는다. 채운 칸의 열쇠만 둔다.** 진도를 세는 데는 그것으로 충분하고,
   * 학생이 쓴 글이 대시보드 응답에 실려 나갈 이유가 없다.
   *
   * 비율이 아니라 열쇠 목록인 것이 중요하다. 교사가 단계를 넘기면 "지금까지 요구하는 칸"
   * 이 늘어나는데, 비율을 저장해 두면 그 뒤로 아무것도 안 한 학생이 옛 비율 그대로
   * 초록에 남는다 — 정작 가 봐야 할 학생이 안 보인다. 목록으로 두면 대시보드가 그때그때
   * 지금 단계 기준으로 다시 센다.
   */
  /** 활동지에서 실제로 채운 칸의 열쇠 */
  answeredKeys?: string[];
  /** 그린 획 수. 그리기 단계의 진도를 이것으로 본다 */
  strokeCount?: number;
  /** 마지막으로 활동지·그림에 손댄 시각. 진행률이 낮아도 지금 쓰는 중인지 가른다 */
  workedAt?: number;
}

/**
 * 이탈을 세지 않는 단계.
 *
 * 수업 구조상 화면을 안 보는 게 정상인 구간이 있다. 여기서 세면 오탐이 데이터를 오염시킨다.
 *  · video   — 학생은 전자칠판을 보라고 안내받는다. 태블릿 화면이 저절로 꺼진다
 *  · waiting — 수업 시작 전. 도착 시각이 5분씩 벌어지는 구간이다
 *  · done    — 정리·반납 구간
 */
export const FOCUS_EXEMPT_PHASES: readonly LessonPhase[] = ["waiting", "video", "done"];

/**
 * 이 단계에서 이탈을 세는가.
 *
 * 차시마다 사정이 다르다. 4차시는 "진도 안내" 칸을 AI 관상 체험에 쓰는데, 그 체험은
 * 새 창에서 카메라를 켠다 — 화면을 벗어나는 것이 활동 그 자체다. 세면 안 된다.
 * 그래서 차시별로 제외 단계를 더 얹을 수 있게 열어 둔다.
 */
export function countsFocus(phase: LessonPhase, extraExempt?: readonly LessonPhase[]): boolean {
  if (FOCUS_EXEMPT_PHASES.includes(phase)) return false;
  return !(extraExempt ?? []).includes(phase);
}

/**
 * 10초 미만은 기록하지 않는다.
 *
 * 알림 확인, 실수로 누른 탭 전환이 대부분이다. 이것까지 세면 화면이 의미 없는 숫자로
 * 가득 차서 정작 봐야 할 학생이 묻힌다.
 */
export const AWAY_MIN_MS = 10_000;

/**
 * 대시보드에서 노란 배경으로 표시할 기준.
 *
 * 첫 2주 운영 후 실측으로 보정한다. 셋 중 하나만 넘어도 표시한다 — 오래 한 번 나간 것과
 * 짧게 여러 번 나간 것은 다른 신호지만 둘 다 돌아볼 이유가 된다.
 */
export const AWAY_ALERT = {
  totalMs: 3 * 60_000,
  count: 5,
  longestMs: 2 * 60_000,
} as const;

export interface MoodEntry {
  id: string;
  studentId: string;
  sessionId: string;
  classNo: ClassNo;
  date: string;
  /** 감정어 키 (mood.ts의 MOOD_OPTIONS) */
  mood: string;
  /** 불쾌 -2 ~ 쾌 +2 */
  valence: number;
  /** 비활성 -2 ~ 활성 +2 */
  arousal: number;
  /** 왜 그런지 한 줄. 학생에게는 비공개, 교사만 열람 (PRD 3.3) */
  reason: string;
  /** 교사가 확인했는지. PRD 5.4 미확인 응답 추적용 */
  reviewedByTeacher: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Reflection {
  id: string;
  studentId: string;
  sessionId: string;
  classNo: ClassNo;
  date: string;
  /** 질문별 답. 인덱스가 세션 스냅샷의 reflectionQuestions 순서와 짝을 이룬다. */
  answers: string[];
  /** 자동 임시저장된 미완성 상태인지 (PRD 3.4) */
  draft: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * 생기부 세부특기사항 초안. 문서ID = `회차__과목열쇠__학번` (recordCommentId).
 * 회차를 ID 에 넣어 12월 2차가 1차를 덮지 않는다.
 */
export interface RecordComment {
  id: string;
  /** 회차 ("1", "2" ...) */
  round: string;
  /** 과목 열쇠 (예: "info-2", "mt-1") */
  subjectKey: string;
  studentId: string;
  classNo: ClassNo;
  /** 분반 과목이면 분반 열쇠 */
  groupKey?: string;
  text: string;
  /** draft = 생성된 그대로, edited = 교사가 손봄 */
  status: "draft" | "edited";
  /** ai = 모델 생성, fallback = 규칙 기반 대체 문안 */
  source?: "ai" | "fallback";
  model?: string;
  /**
   * 정보 과목 우수 학생(5문장) 교사 지정. 없으면 자동 추천(scoreExcellence)을 따른다.
   * 문구를 아직 안 만든 학생도 이 값만 든 문서가 있을 수 있다(text·status 없음).
   */
  excellent?: boolean;
  /**
   * 서술 강도(상/중/하) 교사 지정. 없으면 자동 추정(estimateLevel)을 따른다.
   * 교사 전용 - 학생 화면·CSV 로 내보내지 않는다.
   */
  level?: "상" | "중" | "하";
  updatedAt: number;
}

/**
 * 저장된 답 배열을 안전하게 꺼낸다.
 *
 * 질문이 하나였던 시절의 문서에는 answers 가 없다. 그런 문서 하나 때문에 교사 대시보드 전체가
 * 500 으로 죽으면 수업 중에 손쓸 방법이 없다. 읽는 쪽에서 항상 배열을 보장한다.
 */
export function answersOf(reflection: { answers?: string[] } | null | undefined): string[] {
  return Array.isArray(reflection?.answers) ? reflection.answers : [];
}

/** 답이 하나라도 있는지 — 제출 여부·집계 판정에 쓴다 */
export function hasAnswer(reflection: { answers?: string[] }): boolean {
  return answersOf(reflection).some((answer) => answer.trim().length > 0);
}

/** 퀴즈 응답. 문서ID = sessionId__학번 */
export interface QuizAnswer {
  id: string;
  studentId: string;
  sessionId: string;
  classNo: ClassNo;
  date: string;
  /**
   * 문항별 고른 선지 인덱스. 아직 안 고른 문항은 -1.
   * 한 번 고르면 바꿀 수 없다 — 정답 공개를 보고 눈치껏 바꾸는 것을 막는다.
   */
  answers: number[];
  updatedAt: number;
}

/** 저장된 답 배열을 안전하게 꺼낸다 (문항 수가 늘어난 뒤의 옛 문서 대비) */
export function quizAnswersOf(row: { answers?: number[] } | null | undefined): number[] {
  return Array.isArray(row?.answers) ? row.answers : [];
}

// ----------------------------------------------------------------- 작품

/**
 * 획 하나. 키를 한 글자로 줄인 이유는 문서 크기 때문이다.
 * 좌표 수백 개마다 "color"/"width"/"points" 를 반복하면 그것만으로 수십 KB가 된다.
 */
export interface Stroke {
  /** 색 인덱스 (PALETTE) */
  c: number;
  /** 굵기 인덱스 (STROKE_WIDTHS) */
  w: number;
  /** [x0,y0,x1,y1,…] 논리 좌표(1600×1200) 정수 */
  p: number[];
}

export interface TextItem {
  x: number;
  y: number;
  size: number;
  content: string;
}

export type ArtifactStatus = "draft" | "submitted";

/**
 * 학생 작품. 문서ID = activityId__학번
 *
 * sessionId 가 아니라 activityId 로 묶는다 — 2차시에 그린 것을 3차시에 이어 그려야 하고,
 * 태블릿이 죽으면 폰으로 이어 그릴 수 있어야 한다.
 */
export interface Artifact {
  id: string;
  activityId: string;
  studentId: string;
  classNo: ClassNo;
  /** 학생이 고른 장소 */
  place: string;
  year: number;
  strokes: Stroke[];
  texts: TextItem[];
  /** 활동지 답 (WorksheetQuestion.key → 값) */
  answers: Record<string, string>;
  /** 특성 다중 선택 (kind: "traits" 질문의 답) */
  traits: string[];
  /** 출처 — 수행평가1의 "출처 밝히기 태도" 평가 근거 (PRD 7) */
  sources: { site: string; ai: string };
  status: ArtifactStatus;

  /*
   * 수행평가 제출 단계 (7차시).
   *
   * status(draft/submitted)와 따로 둔다. status 는 "갤러리에 올라가는가" 를 가르는
   * 값이라 다른 차시가 이미 쓰고 있고, 여기는 **한 학생이 루프를 어디까지 돌았는가**다.
   * 최종 제출(3)에서만 둘이 함께 올라간다.
   */
  /** 0=미제출 1=1차 2=2차(교사 대기) 3=최종 */
  submitStage?: 0 | 1 | 2 | 3;
  /**
   * 학생이 마지막으로 낸 때 (2차·최종).
   *
   * 차시를 넘어갈 때 "이 학생이 아직 기다리는 중인가" 를 가른다. 단계만 보면
   * 알 수가 없다 — 피드백을 받고 고쳐서 다시 낸 학생도, 통과를 받은 학생도 똑같이
   * 3차이기 때문이다. 이 값이 `teacherFeedback.at` 보다 나중이면 **낸 뒤로 아무도
   * 안 본 글**이고, 그 학생은 다음 차시에도 대기 줄에 서야 한다
   * (carryOverSubmitStage).
   *
   * 교사가 통과로 올리는 3차에는 안 찍는다. 그것은 학생이 낸 것이 아니다.
   */
  submitStageAt?: number;
  /**
   * 게임 점수 전송 확인 (37차). 학생이 자기 게임을 실행해 점수 신호(game-score)가 한 번이라도
   * 오면, 그때 돌린 코드의 지문(htmlHash)을 남긴다. 점수 자체는 저장하지 않는다(38차부터).
   * 지문이 지금 코드와 같을 때만 교사 화면에 「점수 전송 됨」으로 보인다.
   */
  scoreCheck?: { hash: string; at: number };
  /**
   * 1차 제출 때 코드가 짚은 것 + 오탈자.
   *
   * **반영 여부는 저장하지 않는다.** 교사가 여는 순간 다시 세므로(resolveItems),
   * 기다리는 동안 학생이 더 고친 것이 그대로 반영된다.
   */
  aiCheck?: { at: number; items: CheckItem[] };
  /**
   * 단계별 교사 검토 (activity.stepReview 를 켠 차시, 33차 수행평가). 학생이 검토를 요청한 시각과
   * 선생님이 단계마다 남긴 말. 선생님이 답을 하면(verdict 무엇이든) 보상 게임이 열린다.
   */
  stepReviewRequestedAt?: number;
  /** 몇 번째 검토 요청인가 (1차, 2차 ...). 없으면 요청이 있었을 때 1차 */
  stepReviewCount?: number;
  stepFeedback?: StepFeedback;
  /** 차시를 넘어 쌓은 피드백 기록 (33차 피드백을 34차에서도 따로 보이게). 최근 10개 */
  stepFeedbackHistory?: StepFeedback[];
  /**
   * 교사 피드백. 칩은 보조이고 note 가 본체다.
   *
   * `verdict` 는 **말이 아니라 판정**이다. 「통과」면 그 학생은 이 수행평가가 끝난
   * 것이고, 「고치기」면 고쳐서 다시 내야 한다. 학생 화면이 이 값으로 갈린다.
   *
   * 칩 문구로 가르지 않는 이유: 문구는 고쳐진다. 예전에 대기 줄 순서를 보기 문구로
   * 맞혔다가, 문구를 한 번 다듬는 순간 조용히 깨진 적이 있다. 값으로 가른다.
   *
   * 안 적힌 옛 피드백은 「고치기」로 읽는다 — 없는 것을 통과로 보면 안 되기 때문이다.
   */
  teacherFeedback?: {
    at: number;
    chips: string[];
    note: string;
    verdict?: "pass" | "revise";
  };
  /**
   * AI가 미리 써 둔 피드백 **초안**. 학생에게는 절대 안 보인다.
   *
   * 교사가 실제 앱을 눌러 보기 전에, AI가 앱을 열어 보고 초안을 만들어 여기 넣는다.
   * 교사는 「미리 피드백」 화면에서 이 초안을 바탕으로 고쳐서 진짜 피드백(teacherFeedback)을
   * 저장한다. 학생 화면은 teacherFeedback 만 읽으므로, 다듬어지지 않은 초안이 새어 나갈
   * 일이 없다 (인간과 인공지능 4차시).
   */
  aiFeedbackDraft?: string;

  /**
   * 나의 뇌구조 AI 이미지 (마음 톡톡 8회기). base64 PNG data URL.
   *
   * **answers 가 아니라 전용 필드로 둔다** — 클라이언트 자동저장(artifact 라우트)이 못 덮고
   * (그 라우트는 place/year/answers/traits/sources/strokes/texts 만 건드린다), 갤러리 카드
   * (toCard)는 answers·strokes·texts 만 싣기에 이미지가 친구에게 나가는 경로를 아예 안 지난다.
   * 서버 라우트(/api/student/brain-image)만 쓴다. 재생성하면 교체된다.
   */
  brainImage?: { dataUrl: string; at: number };

  /** 교사가 숨김 처리했는지. 갤러리에서 빠진다 */
  hidden: boolean;
  /**
   * 그림 저장 순번. 클라이언트가 저장할 때마다 1씩 올려 보내고, 서버는 이보다 낮은
   * 번호의 요청을 무시한다.
   *
   * 없으면 이런 일이 생긴다: 자동저장(획 10개)이 날아가는 중에 교사가 단계를 넘겨
   * 마지막 저장(획 12개 전체)이 함께 출발한다. 둘의 도착 순서는 보장되지 않아서,
   * 늦게 도착한 옛 요청이 최신 그림을 덮어쓰거나 같은 획을 두 번 붙인다.
   */
  saveRev: number;
  createdAt: number;
  updatedAt: number;
}

/** 피드백. 문서ID = artifactId__작성자학번 (교사는 작성자 자리에 "teacher") */
export interface ArtifactFeedback {
  id: string;
  artifactId: string;
  /** 작성자 학번. 교사가 쓴 것은 "teacher" */
  authorId: string;
  /** 대상 작품 주인의 학번 — 내가 받은 피드백을 찾을 때 쓴다 */
  ownerId: string;
  classNo: ClassNo;
  /** "이 그림에 쓰인 기술이 뭘까?" — 맞히기 */
  foundTech: string;
  /** "궁금한 점 하나" */
  question: string;
  /** 38차 「좋았던 점」 (feedbackPrompts.good 이 있는 차시만) */
  good?: string;
  /** 39차 실시간 현황: 마지막으로 게임을 연 시각 */
  openedAt?: number;
  /** 39차 실시간 현황: 점수가 온 판 수 */
  plays?: number;
  /** 39차 실시간 현황: 마지막 판 점수와 시각 */
  lastScore?: number;
  lastScoreAt?: number;
  /**
   * 38차 연습 기록: 피드백을 낼 때 그 학생이 이 게임에서 낸 최고 점수(게임이 보낸 점수 신호).
   * 39차 대회 기록과 섞이지 않게 이름부터 「연습」이다. 순위판에 쓰지 않는다.
   */
  practiceBest?: number;
  /** 38차 「해봄」: 이 친구 게임을 처음 연 시각 (markPlayed). 글이 없어도 문서가 생긴다 */
  playedAt?: number;
  /** 38차 연습 최고 기록을 낸 시각 (순위표 동점이면 먼저 낸 사람이 위) */
  practiceAt?: number;
  /** 교사가 숨김 - 작품 주인에게 안 보인다 (38차, 교사 대시보드에서 하나씩) */
  hiddenByTeacher?: boolean;
  /** 교사 승인 - 세션 feedbackApproval 이 켜져 있으면 승인된 것만 작품 주인에게 보인다. 글을 고치면 풀린다 */
  approvedByTeacher?: boolean;
  /** 작품 주인의 한 줄 응답 */
  authorReply: string;
  /**
   * 이모지 반응. 글을 안 써도 표현할 수 있게 (PRD 3.5 — 반응은 열되 서열화는 피한다).
   *
   * 여러 개를 함께 누를 수 있다. 하나만 고르게 하면 "놀랐고 아이디어도 좋다"를 표현할 수
   * 없어서, 학생은 결국 아무 것이나 하나 누르고 만다.
   */
  reactions?: string[];
  /** @deprecated 하나만 누를 수 있던 때의 값. 읽을 때 reactions 로 옮겨 본다 */
  reaction?: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * 교사 전용 발표 평가 (인간과 인공지능 7·8차시). **학생에게 절대 안 보인다.**
 *
 * teacherFeedback 과 **완전히 분리된 별도 컬렉션(teacherEvals)** 에 저장한다 — 문서 ID 는
 * `${activityId}__${studentId}`(artifactId 와 같은 꼴이지만 다른 컬렉션). 학생이 닿는 어떤
 * 라우트·컴포넌트도 이 컬렉션을 조회하지 않는다(교사 /teacher/eval 에서만 읽고 쓴다).
 * 기준·척도는 teacher-eval.ts 의 TEACHER_EVAL_CRITERIA·TEACHER_EVAL_MAX 를 따른다.
 */
export interface TeacherEval {
  id: string;
  activityId: string;
  studentId: string;
  classNo: ClassNo;
  /** 기준 key → 점수(0~TEACHER_EVAL_MAX) */
  scores: Record<string, number>;
  comment: string;
  /** 마지막 저장 시각 */
  at: number;
  /** 저장한 교사(uid) — 감사·귀속용, 학생에게 안 나간다 */
  by: string;
}

/** 교사가 쓴 피드백의 작성자 자리 값 */
export const TEACHER_AUTHOR_ID = "teacher";

/**
 * 고를 수 있는 이모지 반응.
 *
 * 넷으로 제한한다. 종류를 늘리면 "좋아요 수"가 되어 잘 그린 순위가 생기고,
 * 그림 못 그린다고 생각하는 학생이 손을 놓는다 (PRD 9장 — 서열화는 피한다).
 * 그래서 부러움·놀람·응원처럼 방향이 다른 것만 남겼다.
 */
export const REACTIONS = ["👍", "😮", "💡", "❤️"] as const;
export type Reaction = (typeof REACTIONS)[number];

export function isReaction(value: string): value is Reaction {
  return (REACTIONS as readonly string[]).includes(value);
}

/**
 * 저장된 반응을 배열로 꺼낸다.
 *
 * 처음에는 하나만 누를 수 있어서 `reaction` 문자열로 저장했다. 그 시절 문서가 남아 있으므로
 * 읽을 때 두 형태를 모두 받는다. 목록에 없는 이모지는 버린다.
 */
export function reactionsOf(row: { reactions?: string[]; reaction?: string }): Reaction[] {
  const raw = row.reactions ?? (row.reaction ? [row.reaction] : []);
  return [...new Set(raw.filter(isReaction))];
}

/** 시간표 한 줄. 반별 요일·교시를 등록하면 학기 전체 세션을 생성한다. */
export interface TimetableSlot {
  classNo: ClassNo;
  /** 0=일 ... 6=토 */
  weekday: number;
  period: number;
}

/** 학생 브라우저 세션에 담기는 내용 (서명된 HttpOnly 쿠키) */
export interface StudentSessionPayload {
  studentId: string;
  name: string;
  classNo: ClassNo;
  sessionId: string;
  temporary: boolean;
}

/** 코드 검증 통과 후 학번 입력 단계까지만 유효한 단기 토큰 */
export interface CodeTokenPayload {
  sessionId: string;
  classNo: ClassNo;
}

/** 모든 게임 해 보기와 투표 (41차) - 차시 계획에서 바꾸는 값 */
export interface ExploreVoteConfig {
  /** 표를 합치는 묶음 이름. 같은 이름을 쓰는 세션(1-2, 1-3)의 표가 한데 모인다 */
  bundleId: string;
  /** 게임 코드가 있는 활동 통 */
  sourceActivityId: string;
  htmlKey: string;
  titleKey: string;
  introKey: string;
  vibeKey?: string;
  /** 게임을 만든 반 */
  classes: number[];
  /** 투표하는 반 (배정 차례를 고르게 나누는 데 쓴다) */
  voterClasses: number[];
  /** 이보다 짧은 코드는 빈 코드로 보고 뺀다 */
  minHtmlLength: number;
  /** 처음 배정하는 게임 수, 「더 해 보기」 한 번에 더 주는 수 */
  assignCount: number;
  moreCount: number;
  votesPerStudent: number;
  reasonMaxLength: number;
  /** 뽑는 규칙의 처음 값. 교사 패널에서 바꾸면 그 값이 먼저다 */
  settings?: Partial<ExploreVoteSettings>;
}

/**
 * 2차 반대항전 (42차, 12/22 교사 확정). 41차 투표로 뽑힌 게임만, 점수 매기기는 1차와 같다(class-rank.ts).
 * 기록은 contestRoundScores(문서 ID = `회차__작품ID__학번`)에만 쓴다.
 */
export interface ContestRoundConfig {
  /** 회차 이름. 같은 이름을 쓰는 세션(네 반)의 기록이 한 순위로 모인다 */
  roundId: string;
  /** 게임 코드가 있는 활동 통과 칸 (41차와 같다) */
  sourceActivityId: string;
  htmlKey: string;
  titleKey: string;
  introKey: string;
  vibeKey?: string;
  /** 41차 후보를 고를 때 쓴 값 (게임 번호를 41차와 같게 매기려고 그대로 둔다) */
  classes: number[];
  minHtmlLength: number;
  /** 겨루는 게임 (작품 ID). 41차 투표 결과로 정했다 */
  gameIds: string[];
  /** 사본에서 바꿀 글자 (12/22 교사: 10217 「이강선」 -> 「이oo」). 학생 원본은 그대로 */
  replaceText?: { artifactId: string; from: string; to: string }[];
  /** 만든 학생 이름을 가리지 않는 게임 (작품 ID). 12/23 교사: 10217 본인 허락 받음. 학번은 그대로 가린다 */
  showOwnerName?: string[];
}
/** 뽑는 규칙 (41차). 교사 패널에서 바꿀 수 있다 */
export interface ExploreVoteSettings {
  /** class: 만든 반마다 topPerClass 편, all: 전체에서 topTotal 편 */
  groupBy: "class" | "all";
  topPerClass: number;
  topTotal: number;
  /** votes: 득표수 먼저, rate: 해 본 사람 대비 득표율 먼저 */
  sortBy: "votes" | "rate";
  /** 교사가 목록에서 뺀 게임의 작품 ID */
  excludedIds: string[];
}

/** 우리 반 대표 게임 투표 설정 (37차). 교사 미확정 값이라 계획(lessonPlans)에서 바꿀 수 있게 둔다 */
export interface GameVoteConfig {
  /** 학생에게 보여 줄 투표 기준 한 줄 */
  criterion: string;
  /** 한 사람이 내는 표 수 (같은 게임 중복 불가) */
  votesPerStudent: number;
  /** 대표로 뽑는 게임 수 */
  topN: number;
  /** 내 게임에도 투표할 수 있는가 (기본 false) */
  allowSelf?: boolean;
  /** 투표 대상 게임 코드가 든 html_play 칸 키 */
  htmlKey: string;
  /** 게임 이름 칸 키 (없으면 「게임 N」) */
  titleKey?: string;
}

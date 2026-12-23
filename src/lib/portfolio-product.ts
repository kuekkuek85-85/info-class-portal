/**
 * 2학기 활동 돌아보기의 「완성 산출물」 (12/24 교사 요청: 질문/답 목록 말고 산출물처럼).
 *
 * 학생 본인 artifact.answers 에서 그 활동의 완성품을 다시 짠다. 순수 함수라 친구 답이 섞일 길이 없다
 * (라우트가 본인 artifact 만 넘긴다). 코드·게임 HTML 은 여기서도 쓰지 않는다.
 *
 *  - career-plan        : 디지털 시민 리포트 기사 지면 (news-paper.tsx 그대로, 그림은 라우트의 drawing)
 *  - future-2040        : 미래 그림 카드 (그림 + 제목 + 기술 설명)
 *  - future-job         : 미래 직업 카드 (사라질 직업 / 생겨날 직업)
 *  - digital-ethics     : 사이버 윤리 사례 리포트
 *  - microbit-makecode  : 피지컬 컴퓨팅 프로젝트 소개 카드
 *  - game-upgrade       : 내 게임 카드 (제목, 소개, 업그레이드 아이디어)
 * 답이 모자라면 null - 화면은 예전처럼 답 목록만 보여 준다.
 */

export type PortfolioProduct =
  | {
      kind: "news";
      title: string;
      scene: string;
      change: string;
      real: string;
      interview: string;
      caption: string;
      template: string;
    }
  | { kind: "picture"; title: string; techs: string; definition: string; example: string }
  | { kind: "jobs"; aiJob: string; myJob: string; vanish: { job: string; why: string }[]; rise: { job: string; why: string }[] }
  | { kind: "ethics"; topic: string; cause: string; cope: string[]; preventSelf: string; preventGroup: string; reflect: string }
  | {
      kind: "project";
      problem: string;
      who: string;
      when: string;
      goal: string;
      inputs: string[];
      outputs: string[];
      features: string[];
      done: string;
      link: string;
    }
  | { kind: "game"; title: string; base: string; howto: string; idea: string };

import { looksLikeCode } from "./portfolio-scope.ts";

type Answers = Record<string, string | undefined>;

const MAX = 1200;
/** 글 한 칸. 코드처럼 보이면 비운다 (코드·HTML 은 돌아보기에 싣지 않는다) */
const text = (answers: Answers, key: string) => {
  const value = String(answers[key] ?? "").trim().slice(0, MAX);
  return looksLikeCode(value) ? "" : value;
};

/** 여러 개 고르기·목록 칸: JSON 배열이면 풀고, 아니면 쉼표·줄바꿈으로 나눈다 */
export function listOf(raw: string | undefined): string[] {
  const value = String(raw ?? "").trim();
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (Array.isArray(parsed)) return parsed.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 12);
  } catch {
    // 글 그대로
  }
  return value
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 12);
}

const isLink = (value: string) => /^https?:\/\/\S+$/i.test(value);

export function buildProduct(activityId: string, answers: Answers): PortfolioProduct | null {
  const t = (key: string) => text(answers, key);
  switch (activityId) {
    case "career-plan": {
      const product = {
        kind: "news" as const,
        title: t("news_title"),
        scene: t("news_scene"),
        change: t("news_change"),
        real: t("news_real"),
        interview: t("news_interview"),
        caption: t("news_caption"),
        template: t("news_template"),
      };
      return product.title || product.scene || product.change ? product : null;
    }
    case "future-2040": {
      const product = { kind: "picture" as const, title: t("place_year"), techs: t("techs"), definition: t("definition"), example: t("example") };
      return product.title || product.techs ? product : null;
    }
    case "future-job": {
      const pairs = (prefix: string) =>
        [1, 2, 3].map((n) => ({ job: t(`${prefix}${n}_job`), why: t(`${prefix}${n}_why`) })).filter((p) => p.job);
      const product = { kind: "jobs" as const, aiJob: t("ai_job"), myJob: t("my_job"), vanish: pairs("vanish"), rise: pairs("rise") };
      return product.myJob || product.vanish.length || product.rise.length ? product : null;
    }
    case "digital-ethics": {
      const product = {
        kind: "ethics" as const,
        topic: t("de11_case"),
        cause: t("de11_cause"),
        cope: listOf(answers.de11_cope),
        preventSelf: t("de11_prevent_self"),
        preventGroup: t("de11_prevent_group"),
        reflect: t("de11_reflect"),
      };
      return product.topic || product.cause ? product : null;
    }
    case "microbit-makecode": {
      const link = [t("mb35_link"), t("mb34_link")].find(isLink) ?? "";
      const product = {
        kind: "project" as const,
        problem: t("mb33_what"),
        who: t("mb33_who"),
        when: t("mb33_when"),
        goal: t("mb33_state_goal"),
        inputs: listOf(answers.mb33_in),
        outputs: listOf(answers.mb33_out),
        features: listOf(answers.mb33_func),
        done: t("mb35_test_ok") || t("mb34_impl"),
        link,
      };
      return product.problem || product.goal || product.features.length ? product : null;
    }
    case "game-upgrade": {
      const product = { kind: "game" as const, title: t("gu36_title"), base: t("gu36_game"), howto: t("gu36_howto"), idea: t("gu36_idea") };
      return product.title || product.howto ? product : null;
    }
    default:
      return null;
  }
}

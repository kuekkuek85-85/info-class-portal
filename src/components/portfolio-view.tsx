"use client";

import { useEffect, useState } from "react";

import { ArtifactCanvas } from "@/components/artifact-canvas";
import { NewsPaper, templateOf } from "@/components/news-paper";
import type { PortfolioProduct } from "@/lib/portfolio-product";
import type { DrawBackground, Stroke, TextItem } from "@/lib/types";

/**
 * 포트폴리오 — 학생 본인의 지난 회기 활동을 **회기별 아코디언**으로 돌아본다 (마음 톡톡 8회기 성찰).
 *
 * ★ 프라이버시: /api/student/portfolio 가 **본인 것만** 모아 준다. 친구 것은 없고, AI 전송도
 * 없다. 이 화면은 읽기 전용 — 회기를 눌러 펼치면 그때 쓴 활동지 답과 성찰이 라벨과 함께 보인다.
 * 기분(mood) 분석은 '마음일기' 단계로 옮겼다 — 여기엔 없다.
 */

interface PortfolioItem {
  label: string;
  value: string;
  link: boolean;
  /** 접힌 「코드 보기」로 보여 줄 코드 */
  code?: boolean;
}
interface PortfolioSession {
  activityId: string;
  heading: string;
  subhead: string;
  lessonNo: number;
  items: PortfolioItem[];
  reflections: { question: string; answer: string }[];
  drawing: { strokes: Stroke[]; texts: TextItem[]; title: string; background?: DrawBackground | null } | null;
  /** 정보 2학기 돌아보기: 그 활동의 완성 산출물 (lib/portfolio-product.ts). 있으면 늘 펼쳐 보인다 */
  product?: PortfolioProduct | null;
  reporter?: string;
}

/** named: 수업 이름표(portfolioSections)를 쓰는 차시. '8주·회기' 대신 '수업' 이라고 부른다 */
// onlyHeading: 돌아보기 묶음 단계(정보 43차). 그 이름의 묶음만 보여 준다
export function PortfolioView({ named = false, onlyHeading }: { named?: boolean; onlyHeading?: string }) {
  const [allSessions, setSessions] = useState<PortfolioSession[] | null>(null);
  const sessions = allSessions && onlyHeading ? allSessions.filter((s) => s.heading === onlyHeading) : allSessions;
  const [summaries, setSummaries] = useState<Record<string, { when?: string; purpose?: string; learned?: string }>>({});
  const summary = onlyHeading ? summaries[onlyHeading] : undefined;
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/student/portfolio");
        const result = await response.json();
        if (cancelled) return;
        if (result.ok) {
          setSessions(result.sessions ?? []);
          setSummaries(result.summaries ?? {});
        }
        else setError(result.message ?? "기록을 불러오지 못했어요.");
      } catch {
        if (!cancelled) setError("기록을 불러오지 못했어요.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return <p className="rounded-xl border border-line bg-card px-4 py-4 text-sm text-muted">{error}</p>;
  }
  if (!sessions) {
    return <p className="rounded-xl border border-line bg-card px-4 py-4 text-sm text-muted">내 기록을 불러오는 중…</p>;
  }

  return (
    <section className="flex flex-col gap-4">
      {onlyHeading ? (
      <div>
        {/* 안내 문구 없음 (12/24 교사) */}
        <h2 className="t-headline">{onlyHeading}</h2>
        {/* 묶음 요약 카드 (12/24 교사): 언제, 왜 했나, 배운 것. 데이터(portfolioSections.summary)에서 */}
        {summary && (
          <div className="mt-2 flex flex-col gap-1.5 rounded-xl border border-ink bg-lime/40 px-3 py-3">
            {summary.when && <p className="t-caption font-semibold">{summary.when}</p>}
            {summary.purpose && (
              <p className="t-body-sm">
                <span className="font-semibold">목적: </span>
                {summary.purpose}
              </p>
            )}
            {summary.learned && (
              <p className="t-body-sm">
                <span className="font-semibold">배운 것: </span>
                {summary.learned}
              </p>
            )}
          </div>
        )}
      </div>
      ) : (
      <div>
        <h2 className="t-headline">{named ? "지난 수업, 내가 남긴 기록" : "지난 8주, 내가 남긴 기록"}</h2>
        <p className="t-body mt-1">
          {named ? "수업을" : "회기를"} 눌러 펼치면 그때 내가 쓴 활동지와 성찰이 보여요. 천천히 읽어 보고, 아래 활동지에 그때 마음을 적어 봐요.
        </p>
        <p className="t-caption mt-1">이 기록은 나만 봐요. 친구에게 보이지 않아요.</p>
      </div>
      )}

      {sessions.length === 0 && onlyHeading ? (
        <p className="rounded-xl border border-line bg-card px-4 py-4 text-sm text-muted">
          이 활동에 저장된 내 기록을 못 찾았어요. 그때 결석했거나 다른 곳에 만들었을 수 있어요.
        </p>
      ) : sessions.length === 0 ? (
        <p className="rounded-xl border border-line bg-card px-4 py-4 text-sm text-muted">
          지난 {named ? "수업" : "회기"}에 저장된 기록을 아직 못 찾았어요. 아래 활동지에 기억나는 활동과 그때 마음을 적어 봐요.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sessions.map((s) => {
            // 묶음 단계(정보 43차)는 접기 없이 처음부터 다 펼친다 (12/24 교사). 코드 보기만 접힌 채
            const isOpen = onlyHeading ? true : (open[s.activityId] ?? false);
            return (
              <li key={s.activityId} className="overflow-hidden rounded-2xl border border-line bg-card">
                {onlyHeading ? (
                  <div className="flex flex-col px-4 py-3">
                    <span className="t-subhead">{s.heading}</span>
                    {s.subhead && <span className="t-caption mt-0.5">{s.subhead}</span>}
                  </div>
                ) : (
                <button
                  type="button"
                  onClick={() => setOpen((prev) => ({ ...prev, [s.activityId]: !isOpen }))}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <span className="flex flex-col">
                    <span className="t-subhead">{s.heading}</span>
                    {s.subhead && <span className="t-caption mt-0.5">{s.subhead}</span>}
                  </span>
                  <span className="t-caption shrink-0" aria-hidden="true">
                    {s.product ? (isOpen ? "답 접기 ▲" : "답 모두 ▼") : isOpen ? "접기 ▲" : "펼치기 ▼"}
                  </span>
                </button>
                )}

                {s.product && (
                  <div className="border-t border-line px-3 py-3">
                    <ProductView product={s.product} drawing={s.drawing} reporter={s.reporter ?? ""} />
                  </div>
                )}

                {isOpen && (
                  <div className="flex flex-col gap-3 border-t border-line px-4 py-3">
                    {s.items.length === 0 && s.reflections.length === 0 && !s.drawing && (
                      <p className="t-caption">이 {named ? "수업" : "회기"}에 저장된 답이 없어요.</p>
                    )}

                    {s.drawing && !s.product && (
                      <figure>
                        <ArtifactCanvas
                          strokes={s.drawing.strokes}
                          texts={s.drawing.texts}
                          background={s.drawing.background ?? undefined}
                          pixelWidth={360}
                          className="h-auto w-full max-w-sm rounded-lg border border-line bg-white"
                        />
                        <figcaption className="t-caption mt-1">{s.drawing.title}</figcaption>
                      </figure>
                    )}

                    {s.items.map((item, i) => (
                      <div key={`a-${i}`}>
                        <p className="text-sm font-medium text-muted">{item.label}</p>
                        {item.link ? (
                          <a
                            href={item.value}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex max-w-full items-center gap-1 rounded-lg border border-ink bg-lime px-3 py-1.5 text-sm font-semibold"
                          >
                            <span className="shrink-0">{/makecode/i.test(item.value) ? "MakeCode에서 열기" : "링크 열기"} ↗</span>
                            <span className="min-w-0 truncate font-normal text-muted">{item.value.replace(/^https?:\/\//, "")}</span>
                          </a>
                        ) : item.code ? (
                          <details className="mt-1 rounded-lg border border-line bg-background">
                            <summary className="cursor-pointer px-3 py-1.5 text-sm font-semibold">코드 보기</summary>
                            <pre className="max-h-96 overflow-auto border-t border-line px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre">
                              {item.value}
                            </pre>
                          </details>
                        ) : (
                          <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed">{item.value}</p>
                        )}
                      </div>
                    ))}

                    {s.reflections.length > 0 && (
                      <div className="mt-1 flex flex-col gap-3 rounded-xl border border-line bg-background px-3 py-3">
                        <p className="t-caption font-medium">그때의 성찰</p>
                        {s.reflections.map((r, i) => (
                          <div key={`r-${i}`}>
                            <p className="text-sm font-medium text-muted">{r.question}</p>
                            <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed">{r.answer}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ── 완성 산출물 (12/24 교사: 질문/답 목록 말고 산출물처럼). 본인 것만, 읽기 전용, 휴대폰 한 단 ── */

type Drawing = PortfolioSession["drawing"];

function Picture({ drawing }: { drawing: Drawing }) {
  if (!drawing) return null;
  return (
    <ArtifactCanvas
      strokes={drawing.strokes}
      texts={drawing.texts}
      background={drawing.background ?? undefined}
      pixelWidth={720}
      className="h-auto w-full rounded-lg border border-line bg-white"
    />
  );
}

function Card({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border-2 border-ink bg-white p-4">
      <p className="t-eyebrow">{eyebrow}</p>
      {title && <h3 className="t-headline break-words">{title}</h3>}
      {children}
    </article>
  );
}

function Block({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <div>
      <p className="t-caption font-semibold">{label}</p>
      <p className="t-body whitespace-pre-wrap break-words">{value}</p>
    </div>
  );
}

function Chips({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="t-caption font-semibold">{label}</p>
      <ul className="mt-1 flex flex-wrap gap-1">
        {items.map((item, i) => (
          <li key={i} className="rounded-full border border-ink bg-lime px-2 py-0.5 t-body-sm">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProductView({ product, drawing, reporter }: { product: PortfolioProduct; drawing: Drawing; reporter: string }) {
  switch (product.kind) {
    case "news":
      return (
        <NewsPaper
          template={templateOf(product.template)}
          data={{
            title: product.title,
            scene: product.scene,
            change: product.change,
            real: product.real,
            interview: product.interview,
            caption: product.caption,
            strokes: drawing?.strokes ?? [],
            texts: drawing?.texts ?? [],
            reporter,
          }}
        />
      );
    case "picture":
      return (
        <Card eyebrow="2040년 미래 그림" title={product.title}>
          <Picture drawing={drawing} />
          <Block label="그림 속 기술" value={product.techs} />
          <Block label="내 말로 설명" value={product.definition} />
          <Block label="지금 쓰이는 곳" value={product.example} />
        </Card>
      );
    case "jobs":
      return (
        <Card eyebrow="미래 사회와 나의 진로" title={product.myJob ? `나의 꿈: ${product.myJob}` : ""}>
          {product.aiJob && <p className="t-body-sm">AI가 추천해 준 직업: {product.aiJob}</p>}
          {product.vanish.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="t-caption font-semibold">사라질 직업</p>
              {product.vanish.map((p, i) => (
                <p key={i} className="t-body-sm break-words">
                  <b>{p.job}</b>
                  {p.why ? ` · ${p.why}` : ""}
                </p>
              ))}
            </div>
          )}
          {product.rise.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="t-caption font-semibold">생겨나거나 잘 나갈 직업</p>
              {product.rise.map((p, i) => (
                <p key={i} className="t-body-sm break-words">
                  <b>{p.job}</b>
                  {p.why ? ` · ${p.why}` : ""}
                </p>
              ))}
            </div>
          )}
        </Card>
      );
    case "ethics":
      return (
        <Card eyebrow="디지털 시민 리포트 2부 · 사이버 윤리" title={product.topic}>
          <Block label="원인과 피해" value={product.cause} />
          <Chips label="대처 방안" items={product.cope} />
          <Block label="예방: 나 혼자" value={product.preventSelf} />
          <Block label="예방: 우리 반이나 사회" value={product.preventGroup} />
          <Block label="내 이야기" value={product.reflect} />
        </Card>
      );
    case "project":
      return (
        <Card eyebrow="피지컬 컴퓨팅 프로젝트" title={product.problem ? `문제: ${product.problem}` : "내 프로젝트"}>
          {(product.who || product.when) && (
            <p className="t-body-sm break-words">
              {[product.who && `누가: ${product.who}`, product.when && `언제: ${product.when}`].filter(Boolean).join(" · ")}
            </p>
          )}
          <Block label="해결된 모습" value={product.goal} />
          <Chips label="입력 (센서)" items={product.inputs} />
          <Chips label="출력" items={product.outputs} />
          <Chips label="기능" items={product.features} />
          <Block label="잘 된 것" value={product.done} />
          {product.link && (
            <a href={product.link} target="_blank" rel="noopener noreferrer" className="pill pill-primary t-body-sm self-start">
              MakeCode 에서 열기
            </a>
          )}
        </Card>
      );
    case "game":
      return (
        <Card eyebrow="내가 업그레이드한 게임" title={product.title || "내 게임"}>
          {product.base && <p className="t-caption">원작: {product.base}</p>}
          <Block label="게임 소개" value={product.howto} />
          <Block label="업그레이드 아이디어" value={product.idea} />
        </Card>
      );
    default:
      return null;
  }
}
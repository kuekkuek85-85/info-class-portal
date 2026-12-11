"use client";

import { PracticeLeaderboard } from "@/components/practice-leaderboard";
import { usePolled } from "@/lib/use-polled";

/**
 * 내 게임에 친구들이 남긴 피드백 모아 보기 (38차 ② 내 게임 고치기, worksheet kind "my_feedback").
 *
 * 갤러리 API 의 received(내 작품에 온 피드백)를 그대로 읽는다. 교사가 숨긴 것은 안 오고,
 * 승인 모드면 교사가 승인한 것만 온다(서버가 거른다). 답을 저장하지 않는다.
 * 승인을 기다리는 동안 새 피드백이 오면 보이게 자주 다시 읽는다.
 */

type Received = { id: string; from: string; foundTech: string; question: string; good?: string };
type Prompt = { label: string };
type Data = {
  received: Received[];
  feedbackApproval?: boolean;
  feedbackPrompts?: { good?: Prompt; found: Prompt; question: Prompt };
};

export function MyFeedbackList() {
  const { data, error } = usePolled<Data>("/api/student/gallery", 20_000);
  if (!data) return <p className="t-body-sm">{error || "불러오는 중…"}</p>;
  const rows = data.received.filter((row) => row.foundTech?.trim() || row.question?.trim() || row.good?.trim());
  const goodLabel = data.feedbackPrompts?.good?.label ?? "좋았던 점";
  // 38차는 글상자 하나(이름표 「피드백」). 예전 칸 형식으로 남은 글도 이름표를 달아 보인다
  const foundLabel = data.feedbackPrompts?.found.label || "오류";
  const questionLabel = data.feedbackPrompts?.question.label || "개선점";
  return (
    <div className="flex flex-col gap-2">
      {/* 38차 피드백 17: 내 게임을 친구들이 얼마나 했는지 순위표로 (받은 피드백 수가 바뀌면 다시 읽는다) */}
      <PracticeLeaderboard mine refreshKey={data.received.length} />
      {data.feedbackApproval &&<p className="t-caption">선생님이 확인한 피드백이 여기에 나와요.</p>}
      {rows.length === 0 ? (
        <p className="t-body-sm">
          아직 온 피드백이 없어요. 기다리는 동안 내 게임을 끝까지 해 보고 「점수 전송 확인」이 뜨는지부터 확인해요.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          <li className="t-body-sm font-semibold">받은 피드백 {rows.length}개</li>
          {rows.map((row) => (
            <li key={row.id} className="flex flex-col gap-1 rounded-lg border border-line px-3 py-2">
              {/* 38차 피드백 15: 친구 피드백은 내용만 (서버도 이름 없이 「친구」로 보낸다). 선생님 글만 표시 */}
              {row.from === "선생님" && <p className="t-caption font-semibold">{row.from}</p>}
              {row.good?.trim() && (
                <p className="t-body-sm">
                  <b>{goodLabel}</b> · {row.good}
                </p>
              )}
              {row.foundTech?.trim() && (
                <p className="t-body-sm">
                  <b>{foundLabel}</b> · {row.foundTech}
                </p>
              )}
              {row.question?.trim() && (
                <p className="t-body-sm">
                  <b>{questionLabel}</b> · {row.question}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

import { GalleryView } from "@/components/gallery-view";

/**
 * 38차 역할별 단계 도우미.
 *
 * useCandidateRole: 내가 우리 반 대표 후보(37차 투표 결과)인지 한 번 읽는다.
 *   후보면 "candidate"(내 게임 고치기), 아니면 "others"(후보 게임 계속 하기·기록 도전). 읽기 전엔 null.
 * CandidateGallery: 후보 게임 시험 화면(감상)을 활동지 칸 안에 그대로 띄운다.
 */

export type CandidateRole = "candidate" | "others";

export function useCandidateRole(enabled: boolean): CandidateRole | null {
  const [role, setRole] = useState<CandidateRole | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void fetch("/api/student/candidate-role")
      .then((response) => response.json())
      .then((result) => {
        if (alive && result?.ok) setRole(result.candidate ? "candidate" : "others");
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [enabled]);
  return role;
}

export function CandidateGallery({ disabled, scope }: { disabled?: boolean; scope?: "others" }) {
  return <GalleryView disabled={disabled} noun="게임" scope={scope} />;
}

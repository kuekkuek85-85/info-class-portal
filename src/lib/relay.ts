/**
 * 릴레이(한 장 이어) 그림 그리기 — 데이터 모델과 순수 헬퍼.
 *
 * 모둠이 한 그림을 학번 순 턴제로 이어 그린다. 서버(relayGroups 컬렉션)에 모둠·턴·이미지가
 * 있고 학생은 폴링으로 따라온다. 이 파일은 타입·기본 제시어·순수 계산만 담는다(server-only 아님 —
 * 클라이언트가 타입을 import 한다).
 */

/** 모둠 한 개의 릴레이 상태. Firestore 문서 id = `${sessionId}__g${groupNo}`. */
export interface RelayGroup {
  id: string;
  sessionId: string;
  classNo: number;
  activityId: string;
  groupNo: number;
  /** 모둠원 학번 — 학번 순(턴 순서). */
  members: string[];
  /** 모둠원 이름(members 와 같은 순서) — 화면 표시용. */
  memberNames: string[];
  /** 모둠 주제(제시어). 모둠 나누기 때 배정되고 이후 고정 — 학생이 바꿀 수 없다. */
  topic: string;
  /** 지금까지 이어 그린 합성 이미지(데이터 URL). 아직 없으면 "". */
  image: string;
  /** 지금 그릴 사람의 members 인덱스. members.length 이상이면 끝. */
  turnIndex: number;
  status: "drawing" | "done";
  /** 제출마다 +1. 트랜잭션에서 동시 제출 충돌을 막는 데 쓴다. */
  rev: number;
  updatedAt: number;
  /**
   * 지금 그릴 사람(현재 턴)이 마지막으로 폴링한 시각(ms) — '하트비트'. 그 학생이 폴링할 때마다
   * 갱신된다. 자동 넘김은 이 값이 오래됐을 때(= 그 학생이 접속해 있지 않음)에만 넘긴다. 접속해
   * 그리는 중인 학생은 계속 폴링하므로 최신이라, 절대 억울하게 넘어가지 않는다. 턴이 바뀌면 다음
   * 사람이 처음 폴링할 때 다시 채워진다.
   */
  drawerSeenAt?: number;
  /**
   * 지금 차례가 시작된 시각(ms). 턴이 바뀔 때마다 새로 적는다. 서버 마감 계산과 학생 화면
   * 타이머의 기준. 옛 문서에는 없을 수 있어 그때는 updatedAt 을 쓴다(turnStartOf).
   */
  turnStartedAt?: number;
  /** 모둠 나누기(setup) 세대. 세션의 relayGeneration 과 같다. 옛 문서에는 없다. */
  generation?: number;
}

/**
 * 기본 제시어 풀. 시드가 relayTopics 를 주면 그걸 쓰고, 없으면 이걸 쓴다.
 * 중1이 말 없이 그림으로 전하기 좋은, 안전·중립의 **한 단어** 주제들(그리기 쉬운 것).
 */
export const DEFAULT_RELAY_TOPICS: readonly string[] = [
  "소풍",
  "교실",
  "바다",
  "우주",
  "동물",
  "음식",
  "여름",
  "꽃",
  "로봇",
  "공룡",
  "케이크",
  "무지개",
];

/** 지금 그릴 사람의 학번(없으면 null). */
export function currentDrawer(group: Pick<RelayGroup, "members" | "turnIndex" | "status">): string | null {
  if (group.status === "done") return null;
  return group.members[group.turnIndex] ?? null;
}

/**
 * 접속(출석)한 학번들을 섞인 순서대로 N모둠으로 나눈다. 각 모둠 안은 **학번 순**으로 정렬해
 * 턴 순서를 정한다. 섞는 것은 호출자가 미리 한다(streams.ts 의 shuffle) — 여기선 나누고 정렬만.
 */
export function splitIntoGroups(shuffledIds: string[], groupCount: number): string[][] {
  const n = Math.max(1, Math.min(groupCount, shuffledIds.length || 1));
  const groups: string[][] = Array.from({ length: n }, () => []);
  shuffledIds.forEach((id, i) => {
    groups[i % n].push(id);
  });
  // 모둠 안은 학번(문자열) 순으로 — 턴이 학번 순서로 돌게.
  return groups.map((g) => g.slice().sort((a, b) => a.localeCompare(b)));
}

// ---------------------------------------------------------------- 턴 마감 (순수 계산)

/** 현재 그릴 학생의 폴링이 이만큼 끊기면 '접속 안 함'으로 본다(폴링 4초의 약 2.5배). */
export const RELAY_DRAWER_STALE_MS = 10_000;
/** 턴 시간이 지난 뒤 하트비트가 있어도 기다려 주는 최대 유예. 이게 지나면 무조건 넘긴다. */
export const RELAY_HARD_GRACE_MS = 15_000;
/** 한 번의 처리에서 연속으로 넘길 수 있는 최대 턴 수(결석자 여러 명 대비). */
export const RELAY_MAX_CHAIN_STEPS = 30;
/** 릴레이 화면 접속(presence)으로 인정하는 최근 시간. */
export const RELAY_PRESENCE_FRESH_MS = 30_000;

type TurnFields = Pick<
  RelayGroup,
  "members" | "turnIndex" | "status" | "updatedAt" | "turnStartedAt" | "drawerSeenAt"
>;

/** 지금 차례의 시작 시각. 옛 문서(turnStartedAt 없음)는 updatedAt 으로 대신한다. */
export function turnStartOf(g: Pick<RelayGroup, "turnStartedAt" | "updatedAt">): number {
  return typeof g.turnStartedAt === "number" && g.turnStartedAt > 0 ? g.turnStartedAt : g.updatedAt;
}

/**
 * 지금 턴을 서버가 넘겨야 하는가.
 *  - 턴 시간 안이면 넘기지 않는다.
 *  - 턴 시간 + 하드 유예가 지나면 하트비트와 상관없이 넘긴다(무한 대기 방지).
 *  - 그 사이에는 그릴 학생의 하트비트가 끊겼을 때만 넘긴다.
 */
export function isTurnExpired(g: TurnFields, now: number, turnSeconds: number): boolean {
  if (g.status !== "drawing" || !turnSeconds || turnSeconds <= 0) return false;
  if (g.turnIndex >= g.members.length) return false;
  const elapsed = now - turnStartOf(g);
  const limit = turnSeconds * 1000;
  if (elapsed <= limit) return false;
  if (elapsed > limit + RELAY_HARD_GRACE_MS) return true;
  return now - (g.drawerSeenAt ?? 0) > RELAY_DRAWER_STALE_MS;
}

/**
 * 만료된 턴을 넘긴 결과를 계산한다. 첫 턴이 만료됐으면 넘기고, 그다음 차례 학생이 릴레이 화면에
 * 없으면(presentIds 에 없음) 기다리지 않고 바로 이어서 넘긴다(최대 maxSteps). presentIds 가
 * 비어 있으면(접속 정보 없음) 연속 처리 없이 한 턴만 넘긴다.
 * 반환 steps=0 이면 바꿀 것 없음.
 */
export function planAutoAdvance(
  g: TurnFields,
  now: number,
  turnSeconds: number,
  presentIds: ReadonlySet<string>,
  maxSteps = RELAY_MAX_CHAIN_STEPS,
): { steps: number; turnIndex: number; status: RelayGroup["status"] } {
  if (!isTurnExpired(g, now, turnSeconds)) return { steps: 0, turnIndex: g.turnIndex, status: g.status };
  let turnIndex = g.turnIndex + 1;
  let steps = 1;
  while (
    presentIds.size > 0 &&
    steps < maxSteps &&
    turnIndex < g.members.length &&
    !presentIds.has(g.members[turnIndex])
  ) {
    turnIndex += 1;
    steps += 1;
  }
  return { steps, turnIndex, status: turnIndex >= g.members.length ? "done" : "drawing" };
}

/** 이 턴의 마감 시각(ms). 시간 제한이 없으면 null. */
export function turnDeadlineOf(
  g: Pick<RelayGroup, "turnStartedAt" | "updatedAt">,
  turnSeconds: number,
): number | null {
  if (!turnSeconds || turnSeconds <= 0) return null;
  return turnStartOf(g) + turnSeconds * 1000;
}

/**
 * 늦게 온 학생 배치 계획. 아직 그리는 중인 모둠을 먼저, 그중 인원이 가장 적은 모둠의 맨 뒤에
 * 한 명씩 붙인다. 모든 모둠이 끝났으면 인원이 가장 적은 완료 모둠에 붙인다(그 모둠은 다시
 * 그리기 상태가 된다). 반환: 모둠번호 → 붙일 학번들(순서대로).
 */
export function planLateJoins(
  groups: { groupNo: number; size: number; done: boolean }[],
  studentIds: string[],
): Map<number, string[]> {
  const plan = new Map<number, string[]>();
  if (groups.length === 0) return plan;
  const sizes = new Map(groups.map((g) => [g.groupNo, g.size]));
  const anyDrawing = groups.some((g) => !g.done);
  const candidates = groups.filter((g) => (anyDrawing ? !g.done : true));
  for (const id of studentIds) {
    let best = candidates[0];
    for (const c of candidates) {
      const a = sizes.get(c.groupNo) ?? 0;
      const b = sizes.get(best.groupNo) ?? 0;
      if (a < b || (a === b && c.groupNo < best.groupNo)) best = c;
    }
    sizes.set(best.groupNo, (sizes.get(best.groupNo) ?? 0) + 1);
    plan.set(best.groupNo, [...(plan.get(best.groupNo) ?? []), id]);
  }
  return plan;
}

/** 릴레이 화면에 최근 들어와 있는 학번만 고른다. */
export function freshPresentIds(
  presence: { studentId: string; seenAt: number }[],
  now: number,
  freshMs = RELAY_PRESENCE_FRESH_MS,
): Set<string> {
  return new Set(presence.filter((p) => now - p.seenAt <= freshMs).map((p) => p.studentId));
}

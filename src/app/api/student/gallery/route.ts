import { fail, guard, ok } from "@/lib/api";
import {
  flagCareAlert,
  getArtifact,
  getGameVoteResult,
  getSession,
  listSessionArtifacts,
  listFeedbacksFor,
  listStudents,
  studentNameMap,
  voteClassKey,
} from "@/lib/db";
import { contestAnswers } from "@/lib/contest-hooks";
import { checkCrisis } from "@/lib/emotion-lens";
import { orderFor } from "@/lib/game-vote";
import { classGames, voteConfigOf } from "@/lib/game-vote-server";
import {
  activityIdFor,
  assignPeers,
  displayName,
  inViewingOrder,
  isVisible,
  publicIdOf,
  toCard,
  withoutDrawing,
} from "@/lib/gallery";
import { readStudentSession } from "@/lib/session";
import { fixedSince } from "@/lib/vibe-fixed";
import { candidatesOfClasses, CANDIDATE_CLASSES, otherClassKeys } from "@/lib/cross-class-candidates";
import {
  DEFAULT_FEEDBACK_PROMPTS,
  TEACHER_AUTHOR_ID,
  TRAITS,
  reactionsOf,
  type Artifact,
  type ClassSession,
} from "@/lib/types";

/**
 * 왼쪽 필터를 무엇으로 세울지.
 *
 * 차시가 정해 두었으면(galleryFacets) 활동지에 적힌 말을 그대로 항목으로 쓴다.
 * 안 정했으면 그림 활동 기준 — 특성과 장소다.
 *
 * 특성은 아무도 안 고른 것까지 다섯 개를 다 세운다. 고정된 다섯 가지를 배우는 것이
 * 활동의 일부라, 우리 반이 뭘 안 골랐는지도 보이는 편이 낫다. 반대로 장소나 직업은
 * 학생이 적어 넣은 말이라 **실제로 나온 것만** 세운다 — 없는 항목은 누르면 빈 화면이다.
 */
function facetValuesOf(row: Artifact, session: ClassSession): Record<string, string[]> {
  const config = session.activity?.galleryFacets;
  if (config?.length) {
    return Object.fromEntries(
      config.map((facet) => [facet.key, answerValues(row, facet.answerKeys, facet.firstToken)]),
    );
  }
  return { traits: row.traits ?? [], place: row.place ? [row.place] : [] };
}

/**
 * 활동지의 여러 칸에서 적힌 말을 모은다. 빈 칸과 앞뒤 공백은 버린다.
 *
 * 키가 "<rows칸>.<열>" 꼴이면(예: "rule_ideas.type") 그 rows 답(JSON 배열)을 파싱해 그 열의
 * 값들만 모은다 — 상점/벌점처럼 rows 안 한 열로 필터를 세우는 차시(마음 톡톡 7회기 규칙)에 쓴다.
 *
 * firstToken 이 켜지면 각 값의 **첫 낱말만** 쓴다(공백·쉼표·하이픈·콜론·가운뎃점 앞까지).
 * "존중 - 이유…" 같은 자유서술에서 덕목(존중/배려/…)으로 묶을 때(마음 톡톡 6회기 캘리그래피).
 */
function firstTokenOf(value: string): string {
  return (value.split(/[\s,\-:·]+/)[0] ?? value).trim();
}
function answerValues(row: Artifact, keys: string[], firstToken = false): string[] {
  const seen = new Set<string>();
  for (const key of keys) {
    const dot = key.indexOf(".");
    if (dot > 0) {
      const rowsKey = key.slice(0, dot);
      const column = key.slice(dot + 1);
      const raw = String(row.answers?.[rowsKey] ?? "").trim();
      if (!raw) continue;
      try {
        const arr: unknown = JSON.parse(raw);
        if (Array.isArray(arr)) {
          for (const r of arr) {
            const v = String((r as Record<string, unknown>)?.[column] ?? "")
              .replace(/\s+/g, " ")
              .trim();
            if (v) seen.add(v);
          }
        }
      } catch {
        // rows JSON 이 아니면 건너뛴다
      }
      continue;
    }
    const value = String(row.answers?.[key] ?? "")
      .replace(/\s+/g, " ")
      .trim();
    // 한 사람이 같은 말을 두 칸에 적으면 한 번만 센다
    if (value) seen.add(value);
  }
  if (!firstToken) return [...seen];
  // 첫 낱말만 (덕목) — 중복은 한 번으로
  const tokens = new Set<string>();
  for (const v of seen) {
    const t = firstTokenOf(v);
    if (t) tokens.add(t);
  }
  return [...tokens];
}

/**
 * 필터에 세울 항목 수 상한.
 *
 * 한 반 스물여덟 명이 세 칸씩 적으면 서로 다른 말이 예순 개까지 나온다. 그것을 다
 * 세우면 체크박스를 지나는 데만 화면 몇 개가 걸리고, 정작 볼 활동지는 저 아래에 있다.
 * 많이 나온 것부터 세우고, 잘린 개수는 화면에 적는다.
 */
const MAX_OPTIONS = 10;

function facetsFor(session: ClassSession, visible: Artifact[]) {
  const config = session.activity?.galleryFacets;

  if (config?.length) {
    return config.map((facet) => {
      const counts = new Map<string, number>();
      for (const row of visible) {
        for (const value of answerValues(row, facet.answerKeys, facet.firstToken)) {
          counts.set(value, (counts.get(value) ?? 0) + 1);
        }
      }
      const sorted = [...counts.entries()]
        // 많이 적힌 것부터. 같으면 가나다순이라 순서가 매번 같다
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([value, count]) => ({ value, count }));

      return {
        key: facet.key,
        label: facet.label,
        options: sorted.slice(0, MAX_OPTIONS),
        hidden: Math.max(0, sorted.length - MAX_OPTIONS),
        /*
         * 활동지에 쓴 말에서 나온 묶음이다 — 카드 요약에도 그대로 쓸 수 있다.
         * 아래 특성·장소는 카드에 이미 따로 나오므로 요약에 또 적으면 같은 말이 두 번이다.
         */
        fromAnswers: true,
      };
    });
  }

  const places = [...new Set(visible.map((row) => row.place).filter(Boolean))].sort();
  return [
    {
      key: "traits",
      label: "디지털 사회의 특성",
      options: TRAITS.map((trait) => ({
        value: trait,
        count: visible.filter((row) => (row.traits ?? []).includes(trait)).length,
      })),
      hidden: 0,
      fromAnswers: false,
    },
    {
      key: "place",
      label: "장소",
      options: places.map((place) => ({
        value: place,
        count: visible.filter((row) => row.place === place).length,
      })),
      hidden: 0,
      fromAnswers: false,
    },
  ].filter((facet) => facet.options.length > 0);
}

/**
 * 작품 감상 — 우리 반 작품 전체를 한 번에 내려보낸다.
 *
 * **폴링하지 않는다.** 화면을 열 때 한 번, 피드백을 남긴 뒤 한 번만 부른다.
 * 갤러리를 5초마다 다시 읽으면 28명 × 작품 28개가 그대로 읽기 수가 된다 (PRD 10장 D2).
 *
 * 목록과 상세를 따로 부르지 않는다. 격자에 그림을 늘어놓으려면 어차피 모든 작품의 획이
 * 필요하고, 그것을 받아 두면 카드를 눌렀을 때 다시 물어볼 것이 없다. 한 반 규모에서
 * 획을 다 합쳐도 100KB 안쪽이다.
 *
 * **누가 그렸는지는 학생에게 알려 주지 않는다.**
 * 처음에는 실명을 붙였다(익명 뒤에 숨어 장난치는 것을 막으려고). 그런데 실제로 해 보니
 * 반대쪽 문제가 컸다 — 그림을 못 그렸다고 생각하는 학생이 자기 이름이 붙는 것을 민망해한다.
 * 장난은 두 칸짜리 정해진 양식과 교사 숨김으로 막고, 교사 화면에서는 그대로 보인다.
 */
/** 위기 신호로 가린 학생을 교사에게 이미 알렸는지. `수업:학번` */
const flagged = new Set<string>();

export async function GET(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");

    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");

    const activityId = activityIdFor(session);
    if (!activityId) return fail("not_found", "이 차시에는 그리기 활동이 없어요.");

    /*
     * 감정을 쓰는 차시는 서로 구경하기를 열지 않는다.
     *
     * 화면 쪽에서 이미 탭을 안 만들지만 여기서 한 번 더 막는다 — 주소를 직접 치면
     * 그만인 화면 검사와 달리, 이 줄이 없으면 마음 이야기가 실제로 나간다.
     */
    if (session.activity?.galleryEnabled === false) {
      return fail("not_found", "이 수업에서는 서로 구경하기를 하지 않아요.");
    }

    /*
     * 힐링 스페이스(wrapheal) 그림 익명 감상: 이 단계에서는 **그림(strokes)만** 익명으로 싣고
     * 답 글은 전부 뺀다(allowKeys 를 빈 배열로 → toCard 가 answers 를 {} 로 만든다). heal_*·
     * plan_* 등 개인 글·마음일기는 카드에 안 나간다. 캐릭터 감상(gallery 단계)과는 session.phase
     * 로 분기해 간섭하지 않는다(gallery 단계는 지금까지대로 galleryAnswerKeys=canva).
     */
    // 비공개 손그림(뇌구조)이 같은 통에 있으면 카드에서 그림을 통째로 뺀다
    const hideDrawing = session.activity?.galleryHideDrawing === true;
    const cardOf: typeof toCard = (...args) => (hideDrawing ? withoutDrawing(toCard(...args)) : toCard(...args));
    const onHealing =
      session.activity?.healingGallery === true && session.phase === "wrapheal";
    /** 친구에게 보여줄 답 칸. 힐링 감상이면 빈 배열(그림만). 안 정했으면 전부 (galleryAnswerKeys) */
    const allowKeys = onHealing ? [] : session.activity?.galleryAnswerKeys;

    /*
     * 같은 반 것만 읽는다. 다른 반 담벼락은 보이지 않는다 (PRD 3.5).
     * 예외 하나 - 38차 ② 「다른 반 게임 도전」(scope=others): 후보 게임 차시에서만, 다른 반 대표 후보
     * 게임만 연다(12/11 교사 결정). 만든 사람은 그대로 익명이고 반 이름과 게임 이름만 보인다.
     */
    // 39차 반대항전: 1~4반 대표 게임을 한 목록으로 (우리 반·다른 반 구분 없이)
    const allClasses = session.activity?.galleryAllClasses === true && session.activity?.galleryVoteCandidates === true;
    const unplayedFirst = allClasses && session.activity?.galleryUnplayedFirst === true;
    const cross =
      allClasses ||
      (new URL(request.url).searchParams.get("scope") === "others" && session.activity?.galleryVoteCandidates === true);
    const crossRows = cross
      ? await candidatesOfClasses(activityId, allClasses ? CANDIDATE_CLASSES : otherClassKeys(voteClassKey(session)))
      : [];
    const crossClassOf = new Map(crossRows.map((row) => [row.artifact.id, row.classKey]));
    const all = (
      cross ? crossRows.map((row) => row.artifact) : await listSessionArtifacts(session, activityId)
    ).filter(isVisible);
    const mine = await getArtifact(activityId, me.studentId);

    /*
     * 친구에게 넘어가기 전에 위기 신호를 거른다.
     *
     * 감정을 나누는 차시에서는 학생이 쓴 글이 그대로 친구에게 간다. "죽고 싶다" 가
     * 담긴 줄이 스물두 명에게 걸리면, 그 뒤에 일어나는 일을 교사가 통제할 수 없다.
     * 본인 화면에는 그대로 보이고(자기 글은 자기 것이다), 친구 목록에서만 빠진다.
     *
     * 감정 렌즈와 같은 문턱을 쓴다 — 거기서만 막고 여기는 열어 두면 앞문을 잠그고
     * 뒷문을 연 셈이 된다. 공유하는 칸만 검사한다.
     */
    const shared = (row: (typeof all)[number]) =>
      (allowKeys ?? Object.keys(row.answers ?? {}))
        .map((k) => row.answers?.[k] ?? "")
        .join("\n");

    const visible: typeof all = [];
    for (const row of all) {
      if (!checkCrisis(shared(row))) {
        visible.push(row);
        continue;
      }
      /*
       * 가리는 것만으로는 모자라다. 그 학생은 친구 목록에서 빠지므로 아무 말도 못
       * 받는데, 정작 도움이 필요한 사람이 혼자 남는 셈이 된다. 교사에게 알린다.
       *
       * 이 화면은 스물두 명이 번갈아 폴링하므로 한 번만 세도록 기억해 둔다.
       * 서버 인스턴스마다 따로 놀아서 몇 번 더 셀 수는 있는데, 못 세는 것보다 낫다.
       */
      const once = `${session.id}:${row.studentId}`;
      if (!flagged.has(once)) {
        flagged.add(once);
        await flagCareAlert(session.id, row.studentId).catch(() => undefined);
      }
    }

    // 반응·피드백은 한 번에 모아 읽는다 (작품마다 따로 읽으면 읽기 수가 곱해진다)
    const feedbacks = await listFeedbacksFor([
      ...visible.map((row) => row.id),
      ...(mine ? [mine.id] : []),
    ]);

    /** 작품별 이모지 개수와 내가 누른 것들, 내가 쓴 글 */
    const byArtifact = new Map<
      string,
      {
        counts: Record<string, number>;
        myReactions: string[];
        myFoundTech: string;
        myQuestion: string;
        myGood: string;
        myPracticeBest?: number;
        myPlayed?: boolean;
      }
    >();
    for (const row of feedbacks) {
      const entry = byArtifact.get(row.artifactId) ?? {
        counts: {},
        myReactions: [],
        myFoundTech: "",
        myQuestion: "",
        myGood: "",
      };
      // 한 사람이 여러 개를 누를 수 있다 — 누른 것마다 하나씩 센다
      const picked = reactionsOf(row);
      for (const emoji of picked) entry.counts[emoji] = (entry.counts[emoji] ?? 0) + 1;
      if (row.authorId === me.studentId) {
        entry.myReactions = picked;
        entry.myFoundTech = row.foundTech ?? "";
        entry.myQuestion = row.question ?? "";
        entry.myGood = row.good ?? "";
        entry.myPracticeBest = row.practiceBest;
        // 38차 「해봄」: 연 기록, 연습 기록, 글 중 하나라도 있으면 해 본 게임
        entry.myPlayed = Boolean(
          row.playedAt || typeof row.practiceBest === "number" || row.foundTech?.trim() || row.question?.trim() || row.good?.trim(),
        );
      }
      byArtifact.set(row.artifactId, entry);
    }

    /*
     * 필수 2편 배정. 배정 방식은 차시가 정한다 (기본 학번순 순환).
     * "random" 세션은 세션 ID 를 시드로 한 번 섞은 순서 위에 같은 순환을 얹는다 —
     * 여러 반이 섞인 분반에서 학번순으로 같은 반끼리 몰리는 것을 푼다 (gallery.ts 의 assignPeers).
     * 시드가 세션 고정이라 폴링마다 다시 섞이지 않고, 모든 앱은 여전히 정확히 두 번 배정된다.
     */
    // 37차 게임 감상: 게임 코드를 낸 작품끼리만 배정한다 (빈 카드가 배정되지 않게)
    const playKey = session.activity?.galleryNumberKey ? voteConfigOf(session)?.htmlKey : undefined;
    const assignPool = playKey ? visible.filter((row) => (row.answers?.[playKey] ?? "").trim()) : visible;
    /*
     * 38차: 우리 반 대표 후보 게임만 시험한다. 모든 후보가 골고루 시험받도록, 피드백(글)이 적은
     * 게임부터 보여 주고 아직 내가 시험하지 않은 것 중 가장 적게 받은 게임을 꼭 보기로 둔다.
     */
    const ownSelected =
      !cross && session.activity?.galleryVoteCandidates
        ? (await getGameVoteResult(activityId, voteClassKey(session)))?.selected ?? []
        : [];
    const candidateIds = cross
      ? new Set(crossRows.map((row) => row.artifact.id))
      : session.activity?.galleryVoteCandidates
      ? new Set(ownSelected.filter((row) => !row.excluded).map((row) => row.artifactId))
      : null;
    /*
     * 38차 피드백 7(12/11 교사: "꼭 보기 off, 어차피 다 봐야 하니까"): galleryNoAssign 이면 꼭 보기 배정 없이
     * 대표 게임 전체를 한 목록으로. 차례는 고정 - 반 순서, 그 안에서 37차 득표 순위.
     */
    // 피드백 10: 다른 반 목록(cross, 38차에만 있음)은 설정과 상관없이 늘 꼭 보기 없이
    const noAssign = Boolean(candidateIds) && (cross || session.activity?.galleryNoAssign === true);
    const candidateRank = new Map<string, number>(
      cross
        ? crossRows.map((row) => [row.artifact.id, Number(row.classKey) * 1000 + row.rank] as [string, number])
        : ownSelected.map((row) => [row.artifactId, row.rank] as [string, number]),
    );
    const reviewCount = new Map<string, number>();
    for (const row of feedbacks) {
      if (!row.hiddenByTeacher && ((row.foundTech ?? "").trim() || (row.question ?? "").trim() || (row.good ?? "").trim())) {
        reviewCount.set(row.artifactId, (reviewCount.get(row.artifactId) ?? 0) + 1);
      }
    }
    /*
     * 38차: 후보가 오늘(수업 날 한국 시각 0시부터) 바이브 코딩으로 고친 게임은 「고쳐짐」으로 목록 위에 올려
     * 다시 시험받게 한다. 고친 기록은 game-upgrade 활동지의 바이브 코딩 기록(gu36_vibe)에서 읽는다.
     */
    const since = new Date(`${session.date}T00:00:00+09:00`).getTime();
    const fixedIds = new Set(
      candidateIds
        ? visible
            .filter((row) => candidateIds.has(row.id) && fixedSince(row.answers?.gu36_vibe, since))
            .map((row) => row.id)
        : [],
    );
    const fewestFirst =<T extends { id: string }>(rows: T[], idOf: (row: T) => string): T[] =>
      [...orderFor(rows, me.studentId)].sort(
        (a, b) =>
          Number(fixedIds.has(idOf(b))) - Number(fixedIds.has(idOf(a))) ||
          (reviewCount.get(idOf(a)) ?? 0) - (reviewCount.get(idOf(b)) ?? 0),
      );
    const assigned = noAssign
      ? []
      : candidateIds
      ? fewestFirst(
          visible.filter(
            (row) =>
              candidateIds.has(row.id) &&
              row.studentId !== me.studentId &&
              !byArtifact.get(row.id)?.myFoundTech &&
              !byArtifact.get(row.id)?.myQuestion &&
              !byArtifact.get(row.id)?.myGood,
          ),
          (row) => row.id,
        ).slice(0, session.activity?.peerCount ?? 2)
      : assignPeers(assignPool, me.studentId, {
          mode: session.activity?.peerAssign,
          seed: session.id,
          count: session.activity?.peerCount,
        });
    const assignedIds = new Set(assigned.map((row) => row.id));

    /*
     * 배정된 것만 노출하는 차시(galleryAssignedOnly)면, 배정 외 작품은 아예 내려보내지 않는다.
     * 자유 선택·전체 둘러보기가 없는 5차시가 그렇다 — 화면에서 감추는 것만으로는 부족하고
     * (응답에 실려 있으면 개발자 도구로 읽힌다), 목록 자체에서 빼야 한다.
     * 기본(false)은 지금까지처럼 반 전체를 내려보내고 배정 편에 표시만 한다.
     */
    const assignedOnly = session.activity?.galleryAssignedOnly === true;
    /*
     * 37차 교사 요청: 꼭 보기 아래에 같은 반 나머지 게임도 전부 보인다(만든 사람은 그대로 익명).
     * 게임 코드를 낸 작품만 더하고, 꼭 보기를 앞에 두고 나머지는 학생마다 섞은 차례로 둔다.
     */
    const showMore = assignedOnly && session.activity?.galleryShowMore === true;
    const isMore = (row: (typeof visible)[number]) =>
      showMore && (!playKey || (row.answers?.[playKey] ?? "").trim() !== "");

    /*
     * 실명 갤러리(galleryShowNames: true)인 세션에서만 작성자 이름을 붙인다.
     * 기본은 익명 — 플래그가 없으면 아래 author 는 "" 그대로라 지금까지와 완전히 같다.
     * 이름이 필요할 때만 한 반 명단을 한 번 읽어 학번→학생으로 잇는다 (읽기 최소화).
     */
    const showNames = session.activity?.galleryShowNames === true;
    const studentById = showNames
      ? new Map((await listStudents(session.classNo)).map((s) => [s.studentId, s]))
      : null;

    /*
     * 학번 순서를 여기서 끊는다.
     *
     * visible 은 listArtifacts 가 준 학번 순이다. 그 차례 그대로 내보내면 이름을 가려도
     * 자기 자리만 찾으면 앞뒤가 누구인지 다 따라온다 (inViewingOrder 참조).
     * 배정(assigned)은 학번 순 위에서 계산해 둔 뒤라 차례를 바꿔도 그대로 붙어 간다.
     */
    /*
     * 감상을 한 활동에만 좁게 건 차시(galleryAnswerKeys)에서는, **그 칸을 아직 안 낸 학생은
     * 카드로 안 보인다.** 캘리그래피 감상에서 이미지를 안 낸 학생이 빈 카드로 뜨던 것을 막는다
     * (교사 지적). allowKeys 를 안 쓴 차시(그림 갤러리 등)는 그대로 — strokes 로만 낸 작품이
     * 빠지지 않는다. 배정만 노출하는 차시(assignedOnly)는 배정 순환 커버가 깨지지 않게 건드리지 않는다.
     */
    const hasShared = (row: (typeof visible)[number]) =>
      onHealing
        ? (row.strokes?.length ?? 0) > 0 // 힐링 감상은 '그림을 그린' 학생만 카드로(답 글 무관)
        : !allowKeys || allowKeys.some((k) => (row.answers?.[k] ?? "").trim() !== "");

    /*
     * 37차: 게임 이름을 안 적은 카드는 투표 칸과 같은 「게임 N」으로 부른다 (만든 사람은 익명).
     * 번호는 반 안에서 모두에게 같다 (game-vote-server 의 classGames).
     */
    const numberKey = session.activity?.galleryNumberKey;
    const voteConfig = numberKey ? voteConfigOf(session) : null;
    const gameTitles = cross
      ? new Map(crossRows.map((row) => [row.artifact.id, row.title]))
      : voteConfig
        ? new Map((await classGames(session, activityId, voteConfig)).map((game) => [game.artifact.id, game.title]))
        : null;
    const withNumber = <T extends { answers: Record<string, string> }>(card: T, artifactId: string): T =>
      numberKey && gameTitles?.has(artifactId) && !(card.answers[numberKey] ?? "").trim()
        ? { ...card, answers: { ...card.answers, [numberKey]: gameTitles.get(artifactId) ?? "" } }
        : card;

    const withContest = <T extends { answers: Record<string, string> }>(card: T, artifactId: string): T => ({
      ...card,
      answers: contestAnswers(artifactId, card.answers),
    });

    const ordered = inViewingOrder(
      visible
        // 38차: 내 게임이 대표 후보면 목록에 「내 게임」으로 같이 보인다 (피드백 칸 없이)
        // 피드백 9(12/11 교사): 38차 목록은 친구 게임에 집중하도록 내 게임 카드를 뺀다(noAssign 차시)
        // 12/16 교사: 반대항전(allClasses)은 대표 게임을 만든 학생에게도 자기 게임을 보인다 (해 볼 수 있게, 점수는 순위에서 빠짐)
        .filter((row) => row.studentId !== me.studentId || ((!noAssign || allClasses) && Boolean(candidateIds?.has(row.id))))
        // 38차: 대표 후보 게임만
        .filter((row) => !candidateIds || candidateIds.has(row.id))
        // 배정만 노출하는 차시면 여기서 배정 외를 통째로 뺀다 (응답에 아예 안 실린다). 37차 showMore 는 게임 낸 작품을 더한다
        .filter((row) => !assignedOnly || assignedIds.has(row.id) || isMore(row) || row.studentId === me.studentId)
        // 좁힌 감상(allowKeys)에서 공유 칸을 안 낸 학생은 카드로 안 보인다(배정노출 차시는 예외)
        .filter((row) => assignedOnly || hasShared(row))
        .map((row) => ({
          // 정해진 답 칸만 싣는다 — 감정 낱말은 열고 경험 글은 닫는다.
          // 실명 세션이면 author 에 이름을 채우고(익명 세션은 "" 그대로), 답 칸 범위는 그대로다.
          // 반대항전(12/16): 대표 게임에는 교사가 정한 점수 전송 감시 스크립트를 덧붙인다 (원본은 그대로)
          ...withContest(withNumber(cardOf(
            row,
            studentById
              ? displayName(studentById.get(row.studentId))
              : session.activity?.galleryShowStudentId
                ? `by ${row.studentId}`
                : "",
            allowKeys,
          ), row.id), row.id),
          // 꼭 봐야 할 두 편. 자유 선택만 두면 잘 그린 몇 명에게 몰린다 (assignPeers 참조)
          assigned: assignedIds.has(row.id),
          /** 이 활동지가 어느 필터에 걸리는가. 화면은 이것만 보고 거른다 */
          facetValues: facetValuesOf(row, session),
          counts: byArtifact.get(row.id)?.counts ?? {},
          myReactions: byArtifact.get(row.id)?.myReactions ?? [],
          myFoundTech: byArtifact.get(row.id)?.myFoundTech ?? "",
          myQuestion: byArtifact.get(row.id)?.myQuestion ?? "",
          myGood: byArtifact.get(row.id)?.myGood ?? "",
          myPracticeBest: byArtifact.get(row.id)?.myPracticeBest,
          myPlayed: byArtifact.get(row.id)?.myPlayed ?? false,
          fixed: fixedIds.has(row.id),
          isMine: row.studentId === me.studentId,
          // 38차 다른 반 게임: 어느 반 후보인지 (만든 사람은 익명)
          // 우리 반 후보도 「1-3 후보」로 (12/11 교사: 반은 보이고 누구인지는 안 밝힌다)
          ...(allClasses
            ? {}
            : cross
            ? { classLabel: `1-${crossClassOf.get(row.id) ?? ""}` }
            : candidateIds
              ? { classLabel: `1-${voteClassKey(session)}` }
              : {}),
          // 38차: 이 게임이 지금까지 받은 피드백 수 (적은 게임부터 시험하도록 화면에 보인다)
          ...(candidateIds ? { reviews: reviewCount.get(row.id) ?? 0 } : {}),
        })),
    );
    const rest = ordered.filter((card) => !card.assigned && !card.isMine);
    const listed = showMore
      ? [
          ...ordered.filter((card) => card.assigned),
          ...(allClasses
            ? [...rest].sort(
                (a, b) =>
                  // 40차(galleryUnplayedFirst): 아직 안 해 본 게임을 위로. 39차는 꺼 둬서 순서가 그대로다
                  (unplayedFirst ? Number(Boolean(a.myPlayed)) - Number(Boolean(b.myPlayed)) : 0) ||
                  shuffleKey(me.studentId, a.id) - shuffleKey(me.studentId, b.id) ||
                  a.id.localeCompare(b.id),
              )
            : noAssign
            ? [...rest].sort(
                (a, b) =>
                  Number(b.fixed) - Number(a.fixed) ||
                  (candidateRank.get(a.id) ?? 9999) - (candidateRank.get(b.id) ?? 9999) ||
                  a.id.localeCompare(b.id),
              )
            : candidateIds
            ? [...orderFor(rest, me.studentId)].sort(
                (a, b) => Number(b.fixed) - Number(a.fixed) || (a.reviews ?? 0) - (b.reviews ?? 0),
              )
            : orderFor(rest, me.studentId)),
        ]
      : ordered;
    // 38차: 내 게임(대표 후보)은 맨 앞에 「내 게임」으로
    // 반대항전(allClasses)은 친구 게임이 먼저, 내 게임은 맨 끝 (40차 '안 해 본 게임 위로'에도 올리지 않는다)
    const works = allClasses
      ? [...listed.filter((card) => !card.isMine), ...ordered.filter((card) => card.isMine)]
      : [...ordered.filter((card) => card.isMine), ...listed.filter((card) => !card.isMine)];
    // 내 카드를 목록에서 빼는 차시(noAssign)도 있어 목록이 아니라 투표 결과로 본다
    // 피드백 19: 목록에서 뺀(excluded) 대표 게임을 만든 학생은 게임 테스터로 (내 게임 고치기 없음)
    const amCandidate = Boolean(mine && candidateIds?.has(mine.id));

    /*
     * 38차 악플 막기: 교사가 숨긴 피드백은 작품 주인에게 안 간다. 승인 모드(session.feedbackApproval)면
     * 교사가 승인한 것만 간다. 숨기기·승인 값이 없는 예전 피드백은 승인 모드가 아니면 그대로 보인다.
     */
    const approval = session.feedbackApproval === true;
    const received = mine
      ? feedbacks.filter(
          (row) => row.artifactId === mine.id && !row.hiddenByTeacher && (!approval || row.approvedByTeacher === true),
        )
      : [];
    /*
     * 37차 교사 결정: 피드백은 쓴 사람이 보인다(욕설 막기). 만든 사람은 그대로 익명이다.
     * 플래그를 켠 차시만 이름을 읽는다 - 다른 차시는 지금까지처럼 "친구".
     */
    const authorNames = session.activity?.feedbackShowAuthor
      ? await studentNameMap(received.map((row) => row.authorId).filter((id) => id !== TEACHER_AUTHOR_ID))
      : null;

    return ok({
      works,
      mine: mine
        ? {
            /*
             * 내 작품 카드도 **공유 범위(allowKeys)로 좁힌다.** 감상은 캘리그래피만 여는데
             * 내 카드에 나 전달법·갈등 분석 같은 다른 활동 답까지 뜨면, 감상 화면이 활동지
             * 전체로 번진다(교사 지적). allowKeys 를 안 정한 차시는 전부 보이던 그대로.
             * CardNews 는 답이 빈 문항을 건너뛰므로, 좁히면 그 문항은 아예 안 나온다.
             */
            ...cardOf(mine, "내 작품", allowKeys),
            status: mine.status,
            counts: byArtifact.get(mine.id)?.counts ?? {},
          }
        : null,
      /*
       * 이모지만 눌렀다가 취소한 문서는 빼고 보낸다.
       * 안 그러면 내용이 하나도 없는 "친구" 칸이 목록에 남아, 무엇을 받았다는 건지
       * 알 수 없는 빈 카드가 쌓인다.
       */
      received: received
        .filter((row) => row.foundTech?.trim() || row.question?.trim() || row.good?.trim() || reactionsOf(row).length)
        .map((row) => ({
          // 피드백 문서 ID 도 `작품ID__작성자학번` 이라 그대로 내보내면 누가 썼는지 드러난다
          id: publicIdOf(row.id),
          from:
            row.authorId === TEACHER_AUTHOR_ID
              ? "선생님"
              : authorNames
                ? displayName(authorNames.get(row.authorId))
                : "친구",
          foundTech: row.foundTech,
          question: row.question,
          good: row.good ?? "",
          reactions: reactionsOf(row),
          authorReply: row.authorReply ?? "",
        })),
      // 37차: 피드백 칸 위 한 줄 안내 ("내 이름이 함께 보여요")
      feedbackNotice: session.activity?.feedbackNotice ?? "",
      // 38차: 감상 목록 위 안내
      galleryIntro: session.activity?.galleryIntro ?? "",
      // 38차 승인 모드: 쓴 학생에게 "선생님 확인 후 전달돼요", 받는 학생에게 "선생님이 확인한 피드백이 여기에 나와요"
      feedbackApproval: approval,
      // 38차 연습 기록 (후보 게임 시험 차시만)
      practiceRecord: Boolean(candidateIds),
      // 38차 역할 배지: 내 게임이 대표 후보인가 (후보 차시가 아니면 null)
      // 다른 반 목록(scope=others)에서는 내 게임이 없으니 역할을 알 수 없다 - 배지 없이 (역할은 활동지 칸 제목이 알려 준다)
      amCandidate: candidateIds && !cross ? amCandidate : null,
      // 12/16 반대항전: 대표 게임 차시면 반별 순위판을 띄운다
      classContest: Boolean(candidateIds),
      // 39차: 게임 보기 창에 피드백 칸·반응 단추 없음
      noFeedback: session.activity?.galleryNoFeedback === true,
      // 40차: 카드에 「안 해 봤어요」 표시
      unplayedFirst,
      worksheet: session.activity?.worksheet ?? [],
      /**
       * 친구에게 열어 둔 답 칸의 차례. 화면은 카드 요약을 이 차례로 그린다.
       * 안 정한 차시에서는 비어 있고, 지금까지처럼 필터 값으로 요약한다.
       */
      sharedKeys: allowKeys ?? [],
      /** 그 칸들에 붙일 짧은 이름표 (검토 활동에서 "기능 · …" 처럼). 없으면 이름표 없이 값만 */
      sharedLabels: session.activity?.galleryAnswerLabels ?? {},
      // 친구 것에 남기는 두 칸의 질문 — 차시가 정하지 않았으면 그림용 기본값
      feedbackPrompts: session.activity?.feedbackPrompts ?? DEFAULT_FEEDBACK_PROMPTS,
      /*
       * 배정만 노출하는 차시면 화면이 자유 선택·필터·전체 둘러보기를 감춘다.
       * 필터도 쓸모가 없으므로 항목을 비워 보낸다 (배정된 몇 편에 필터는 과하다).
       */
      assignedOnly,
      showMore,
      // 38차: 꼭 보기 없이 대표 게임 전체 한 목록 (화면은 「더 보기」 제목을 안 띄운다)
      noAssign,
      /** 왼쪽 필터를 무엇으로 세울지. 차시마다 다르다 (facetsFor 참조) */
      facets: assignedOnly ? [] : facetsFor(session, visible),
    });
  });
}

/** 39차: 학생마다 고정된 무작위 차례 (새로고침해도 같은 순서). 학번+작품 번호의 FNV-1a 해시 */
function shuffleKey(studentId: string, cardId: string): number {
  let h = 2166136261;
  for (const ch of `${studentId}:${cardId}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

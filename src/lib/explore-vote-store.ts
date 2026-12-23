import "server-only";

import { FieldValue } from "firebase-admin/firestore";

import { COLLECTIONS, getGameVoteResult, listArtifacts, listStudents } from "./db";
import {
  assignGames,
  cleanSettings,
  cleanTitle,
  DEFAULT_EXPLORE_SETTINGS,
  type ExploreBallot,
  type ExplorePick,
  isCandidate,
  maskOwner,
  nextGames,
} from "./explore-vote";
import { db } from "./firebase-admin";
import { publicIdOf } from "./gallery";
import { gameNumbers } from "./game-vote";
import { currentGameHtml } from "./html-sandbox";
import { cached } from "./ttl-cache";
import type { ClassSession, ExploreVoteConfig, ExploreVoteSettings } from "./types";

/**
 * 41차 모든 게임 해 보기와 투표 저장소.
 *
 * **이 파일이 쓰는 컬렉션은 exploreVotes 와 exploreBundles 둘뿐이다.** 37차 투표(gameVotes·gameVoteResults),
 * 반대항전 기록(artifactFeedbacks), 학생 작품(artifacts)은 읽기만 하고 절대 쓰지 않는다
 * (explore-vote.test.ts 가 이 파일과 라우트의 쓰기 대상을 검사한다).
 */

export function exploreConfigOf(session: ClassSession): ExploreVoteConfig | null {
  const config = session.activity?.exploreVote;
  return config?.bundleId && config.sourceActivityId ? config : null;
}

/** 표를 모으는 묶음. 리허설은 따로 모아 실제 표와 섞이지 않게 한다 */
export function bundleOf(session: ClassSession, config: ExploreVoteConfig): string {
  return session.rehearsal ? `${config.bundleId}__rehearsal` : config.bundleId;
}

export type ExploreGame = {
  artifactId: string;
  publicId: string;
  studentId: string;
  author: string;
  classNo: number;
  number: number;
  /** 아래 셋은 만든 학생 이름·학번을 가린 사본 */
  title: string;
  intro: string;
  html: string;
};

/** 후보 게임 전부 (교사가 뺀 게임도 들어 있다). 작품 묶음이 무거워 1분 동안 함께 쓴다 */
/** 게임을 읽는 데 필요한 값만 (42차 2차 반대항전도 같은 목록·번호를 쓴다) */
export type GameSource = Pick<ExploreVoteConfig, "sourceActivityId" | "htmlKey" | "titleKey" | "introKey" | "vibeKey" | "classes" | "minHtmlLength"> & {
  /** 사본에서 바꿀 글자 (42차 교사: 「이강선」 -> 「이oo」). 이름 가리기보다 먼저 적용한다. 원본은 그대로 */
  replaceText?: { artifactId: string; from: string; to: string }[];
  /** 만든 학생 이름을 가리지 않는 게임 (12/23 교사: 본인 허락). 학번은 그대로 가린다 */
  showOwnerName?: string[];
};

export function exploreGames(config: GameSource): Promise<ExploreGame[]> {
  return cached(`explore-games:${JSON.stringify(config)}`, 60_000, () => loadGames(config));
}

async function loadGames(config: GameSource): Promise<ExploreGame[]> {
  const [artifacts, students, results] = await Promise.all([
    listArtifacts(config.sourceActivityId),
    listStudents(),
    Promise.all(config.classes.map((classNo) => getGameVoteResult(config.sourceActivityId, String(classNo)))),
  ]);
  // 대표 게임 = 37차 결과에서 목록 제외(excluded)가 아닌 것
  const representatives = new Set(
    results.flatMap((r) => (r?.selected ?? []).filter((row) => !row.excluded).map((row) => row.artifactId)),
  );
  const roster = new Map(students.map((s) => [s.studentId, s]));
  const rows = artifacts.flatMap((artifact) => {
    const student = roster.get(artifact.studentId);
    if (!student || student.temporary) return [];
    const answers = artifact.answers ?? {};
    const html = currentGameHtml(answers[config.htmlKey], config.vibeKey ? answers[config.vibeKey] : undefined);
    const source = {
      artifactId: artifact.id,
      studentId: artifact.studentId,
      classNo: Number(student.classNo),
      html,
      hidden: artifact.hidden === true,
    };
    if (!isCandidate(source, config, representatives)) return [];
    const owner = { studentId: artifact.studentId, name: config.showOwnerName?.includes(artifact.id) ? "" : student.name };
    const rules = (config.replaceText ?? []).filter((r) => r.artifactId === artifact.id && r.from);
    const swap = (text: string) => rules.reduce((out, r) => out.split(r.from).join(r.to), text);
    return [
      {
        ...source,
        publicId: publicIdOf(artifact.id),
        author: student.name,
        title: cleanTitle(maskOwner(swap(answers[config.titleKey] ?? ""), owner)),
        intro: maskOwner(swap(answers[config.introKey] ?? ""), owner).trim().slice(0, 150),
        html: maskOwner(swap(html), owner),
      },
    ];
  });
  const numbers = gameNumbers(rows.map((row) => row.publicId));
  return rows
    .map((row): ExploreGame => {
      const number = numbers.get(row.publicId) ?? 0;
      return {
        artifactId: row.artifactId,
        publicId: row.publicId,
        studentId: row.studentId,
        author: row.author,
        classNo: row.classNo,
        number,
        title: row.title,
        intro: row.intro,
        html: row.html,
      };
    })
    .sort((a, b) => a.number - b.number);
}

// ------------------------------------------------------------ 교사 설정

export async function exploreSettings(bundleId: string, config: ExploreVoteConfig): Promise<ExploreVoteSettings> {
  const base = cleanSettings(config.settings, DEFAULT_EXPLORE_SETTINGS);
  const doc = await db().collection(COLLECTIONS.exploreBundles).doc(bundleId).get();
  return doc.exists ? cleanSettings(doc.data()?.settings, base) : base;
}

export async function saveExploreSettings(bundleId: string, settings: ExploreVoteSettings): Promise<void> {
  await db().collection(COLLECTIONS.exploreBundles).doc(bundleId).set({ bundleId, settings, updatedAt: Date.now() });
}

// ------------------------------------------------------------ 학생 기록

export interface ExploreVoteDoc {
  bundleId: string;
  studentId: string;
  classNo: number;
  sessionId: string;
  /** 받은 게임 (작품 ID, 받은 차례) */
  assigned: string[];
  /** 해 본 게임 (작품 ID) */
  played: string[];
  picks: ExplorePick[];
  votedAt?: number;
  updatedAt: number;
}

function voteRef(bundleId: string, studentId: string) {
  return db().collection(COLLECTIONS.exploreVotes).doc(`${bundleId}__${studentId}`);
}

export async function listExploreVotes(bundleId: string): Promise<ExploreVoteDoc[]> {
  const snap = await db().collection(COLLECTIONS.exploreVotes).where("bundleId", "==", bundleId).get();
  return snap.docs.map((doc) => doc.data() as ExploreVoteDoc);
}

export function ballotsOf(docs: ExploreVoteDoc[]): ExploreBallot[] {
  return docs.map((d) => ({ studentId: d.studentId, classNo: d.classNo, played: d.played ?? [], picks: d.picks ?? [] }));
}

type Me = { bundleId: string; studentId: string; classNo: number; sessionId: string };

export async function getExploreVote(bundleId: string, studentId: string): Promise<ExploreVoteDoc | null> {
  const doc = await voteRef(bundleId, studentId).get();
  return doc.exists ? (doc.data() as ExploreVoteDoc) : null;
}

/** 처음 들어온 학생에게 게임을 배정한다. 두 번 불러도 처음 배정이 남는다 */
export async function ensureExploreVote(me: Me, games: ExploreGame[], config: ExploreVoteConfig): Promise<ExploreVoteDoc> {
  const ref = voteRef(me.bundleId, me.studentId);
  const assigned = assignGames({
    gameIds: games.map((g) => g.artifactId),
    mine: games.find((g) => g.studentId === me.studentId)?.artifactId ?? null,
    studentId: me.studentId,
    voterClasses: config.voterClasses,
    count: config.assignCount,
    seed: config.bundleId,
  });
  return db().runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (doc.exists) return doc.data() as ExploreVoteDoc;
    const fresh: ExploreVoteDoc = { ...me, assigned, played: [], picks: [], updatedAt: Date.now() };
    tx.set(ref, fresh);
    return fresh;
  });
}

/**
 * 모든 후보 게임(내 게임 제외)을 이 학생 차례로 세운다. 12/21 교사: 6편 배정 대신 전부 보이게.
 * 시작점이 학생마다 달라서 반 탭 안의 첫 게임이 겹치지 않고 고르게 퍼진다.
 */
export function orderAllGames(games: ExploreGame[], studentId: string, config: ExploreVoteConfig): ExploreGame[] {
  const byId = new Map(games.map((g) => [g.artifactId, g]));
  return assignGames({
    gameIds: games.map((g) => g.artifactId),
    mine: games.find((g) => g.studentId === studentId)?.artifactId ?? null,
    studentId,
    voterClasses: config.voterClasses,
    count: config.assignCount,
    seed: config.bundleId,
    take: games.length,
  }).flatMap((id) => byId.get(id) ?? []);
}

/** 게임을 연 순간 「해 봄」으로 적는다. 후보 게임이면 모두 열 수 있다(내 게임은 호출 전에 거른다) */
export async function markExplorePlayed(bundleId: string, studentId: string, artifactId: string): Promise<boolean> {
  const ref = voteRef(bundleId, studentId);
  const doc = await ref.get();
  const data = doc.data() as ExploreVoteDoc | undefined;
  if (!data) return false;
  if (!data.played?.includes(artifactId)) {
    await ref.update({ played: FieldValue.arrayUnion(artifactId), updatedAt: Date.now() });
  }
  return true;
}

/** 더 해 보기. 받은 게임을 다 해 봤을 때만, 가장 적게 해 본 게임부터 준다. 준 편수를 돌려준다 */
export async function giveMoreGames(
  bundleId: string,
  studentId: string,
  games: ExploreGame[],
  config: ExploreVoteConfig,
): Promise<number> {
  // 다른 학생들의 판수는 조금 늦어도 된다 (30초 공유)
  const docs = await cached(`explore-counts:${bundleId}`, 30_000, () => listExploreVotes(bundleId));
  const counts = new Map<string, number>();
  for (const d of docs) for (const id of d.played ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  const ref = voteRef(bundleId, studentId);
  const alive = new Set(games.map((g) => g.artifactId));
  return db().runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data() as ExploreVoteDoc | undefined;
    if (!data) return 0;
    if (data.assigned.some((id) => alive.has(id) && !data.played.includes(id))) return 0;
    const more = nextGames({
      gameIds: games.map((g) => g.artifactId),
      have: data.assigned,
      mine: games.find((g) => g.studentId === studentId)?.artifactId ?? null,
      playCounts: counts,
      studentId,
      count: config.moreCount,
    });
    if (more.length > 0) tx.update(ref, { assigned: [...data.assigned, ...more], updatedAt: Date.now() });
    return more.length;
  });
}

export async function saveExplorePicks(bundleId: string, studentId: string, picks: ExplorePick[]): Promise<void> {
  const now = Date.now();
  await voteRef(bundleId, studentId).update({ picks, votedAt: now, updatedAt: now });
}

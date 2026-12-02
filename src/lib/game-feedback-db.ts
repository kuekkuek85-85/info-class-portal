import "server-only";

import { db } from "./firebase-admin";
import type { GameFeedback } from "./game-feedback";

/**
 * 게임 모음 피드백 댓글 저장소. 컬렉션 gameFeedback, 문서 ID 는 자동.
 * 필드: gameId · studentId · text · createdAt · updatedAt (이름은 저장하지 않는다 - 화면에는 학번만)
 */
const COLLECTION = "gameFeedback";

function col() {
  return db().collection(COLLECTION);
}

export async function listGameFeedback(): Promise<GameFeedback[]> {
  const snap = await col().get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<GameFeedback, "id">) }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function getGameFeedback(id: string): Promise<GameFeedback | null> {
  if (!/^[A-Za-z0-9]{1,40}$/.test(id)) return null;
  const doc = await col().doc(id).get();
  return doc.exists ? { id: doc.id, ...(doc.data() as Omit<GameFeedback, "id">) } : null;
}

export async function countMyGameFeedback(gameId: string, studentId: string): Promise<number> {
  const snap = await col().where("studentId", "==", studentId).get();
  return snap.docs.filter((d) => (d.data() as { gameId?: string }).gameId === gameId).length;
}

export async function createGameFeedback(input: { gameId: string; studentId: string; text: string }): Promise<string> {
  const now = Date.now();
  const ref = await col().add({ ...input, createdAt: now, updatedAt: now });
  return ref.id;
}

export async function updateGameFeedback(id: string, text: string): Promise<void> {
  await col().doc(id).update({ text, updatedAt: Date.now() });
}

export async function deleteGameFeedback(id: string): Promise<void> {
  await col().doc(id).delete();
}

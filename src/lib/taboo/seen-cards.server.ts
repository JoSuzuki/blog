import { Prisma } from '~/generated/prisma/client'
import { prisma } from '~/lib/db.server'
import type { TabooGameState } from './game'

// Which cards each reader has already met, in any room, so a new game deals
// them the ones they have not (see `buildDeck` in game.ts).

/** When any of these readers last saw each card (epoch ms), by card id. */
export const findLastSeen = async (
  userIds: number[],
): Promise<Map<number, number>> => {
  const rows = await prisma.tabooSeenCard.groupBy({
    by: ['cardId'],
    where: { userId: { in: userIds } },
    _max: { seenAt: true },
  })
  return new Map(rows.map((r) => [r.cardId, r._max.seenAt?.getTime() ?? 0]))
}

/**
 * When a write ends a running turn, notes its cards (the one left on the
 * table too) as seen by everyone in the room. Never throws: a turn that is
 * not noted only means a card may come back sooner.
 */
export const recordSeenCards = async (
  userIds: number[],
  before: TabooGameState,
  after: TabooGameState,
) => {
  if (before.phase !== 'playing' || after.phase === 'playing') return
  const cardIds = new Set(before.results.map((r) => r.cardId))
  if (before.cardId !== null) cardIds.add(before.cardId)
  if (cardIds.size === 0 || userIds.length === 0) return
  const seenAt = new Date()
  const rows = userIds.flatMap((userId) =>
    [...cardIds].map((cardId) => Prisma.sql`(${userId}, ${cardId}, ${seenAt})`),
  )
  try {
    await prisma.$executeRaw`
      INSERT INTO "TabooSeenCard" ("userId", "cardId", "seenAt")
      VALUES ${Prisma.join(rows)}
      ON CONFLICT ("userId", "cardId") DO UPDATE SET "seenAt" = EXCLUDED."seenAt"`
  } catch (error) {
    console.error('Noting the seen Tabu cards failed:', error)
  }
}

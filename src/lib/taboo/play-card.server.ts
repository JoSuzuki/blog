import { z } from 'zod'
import type { TabooAck } from '~/lib/realtime/events'
import {
  BUZZ_LOCK_MS,
  LATE_PLAY_GRACE_MS,
  endTurn,
  otherTeam,
  playCard as play,
} from './game'
import {
  commitGame,
  findSeatInGame,
  refuse,
  retryIfChanged,
  secureRandom,
} from './room.server'

const inputSchema = z.object({
  cardId: z.number().int().min(0),
  outcome: z.enum(['correct', 'skipped', 'taboo']),
})

/**
 * The `taboo:card` socket event: the card on the table was guessed or
 * skipped (the speaker says so) or a forbidden word was said (someone on the
 * other team buzzes). The card is named, so a buzz that arrives after the
 * speaker moved on cannot hit the next card. When two players buzz the same
 * card at once only the first counts, and the second is told nothing is wrong.
 */
export const playCard = (
  userId: number,
  roomCode: unknown,
  input: unknown,
): Promise<TabooAck> =>
  retryIfChanged(() => tryPlayCard(userId, roomCode, input))

const tryPlayCard = async (
  userId: number,
  roomCode: unknown,
  input: unknown,
): Promise<TabooAck> => {
  // 1. Validate, and the player's seat in the running game.
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) return refuse('invalid', 'Jogada inválida.')
  const seat = await findSeatInGame({ id: userId }, roomCode)
  if ('ok' in seat) return seat
  const { room, gameState, playerId } = seat
  const { cardId, outcome } = parsed.data
  const now = Date.now()

  // 2. A turn must be running, on this very card.
  if (gameState.phase !== 'playing' || gameState.endsAt === null) {
    return refuse('invalid', 'O turno não está rolando.')
  }
  if (gameState.cardId !== cardId) {
    const last = gameState.results.at(-1)
    if (
      outcome === 'taboo' &&
      last?.cardId === cardId &&
      last.outcome === 'taboo'
    ) {
      return { ok: true }
    }
    return refuse('conflict', 'Essa carta já saiu da mesa.')
  }

  // 3. Who may do what: the speaker scores and skips, the other team buzzes.
  if (outcome === 'taboo') {
    if (!gameState.teams[otherTeam(gameState.team)].includes(playerId)) {
      return refuse('invalid', 'Só o outro time pode apertar Tabu.')
    }
    // Too soon to be about this card: it was meant for the one before.
    if (now < (gameState.dealtAt ?? 0) + BUZZ_LOCK_MS) return { ok: true }
  } else if (gameState.speakerId !== playerId) {
    return refuse('invalid', 'Só quem está falando pode fazer isso.')
  }

  // 4. Too late: the clock ran out, so the turn ends instead.
  if (now > gameState.endsAt + LATE_PLAY_GRACE_MS) {
    await commitGame(room, endTurn(gameState))
    return refuse('invalid', 'O tempo acabou.')
  }

  // 5. Score it, draw the next card, push to everyone.
  return commitGame(room, play(gameState, outcome, now, secureRandom))
}

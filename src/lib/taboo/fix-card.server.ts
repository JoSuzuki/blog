import { z } from 'zod'
import type { TabooAck } from '~/lib/realtime/events'
import { fixCard as fix } from './game'
import type { TabooGameState } from './game'
import {
  GAME_NOT_RUNNING,
  NOT_HOST,
  commitGame,
  findSeat,
  hostOf,
  refuse,
  retryIfChanged,
} from './room.server'

const inputSchema = z.object({
  turnNumber: z.number().int().min(0),
  index: z.number().int().min(0),
  outcome: z.enum(['correct', 'skipped', 'taboo']),
})

/**
 * The `taboo:fix-card` socket event: the host corrects what happened to a card
 * of the turn that ended last (a buzz by mistake, a right answer at the
 * buzzer), and the score follows. Possible until the next turn ends, and
 * after the last turn for as long as the result is up.
 */
export const fixCard = (
  userId: number,
  roomCode: unknown,
  input: unknown,
): Promise<TabooAck> =>
  retryIfChanged(async () => {
    // 1. Validate, and the host's seat in a game that is on or just over.
    const parsed = inputSchema.safeParse(input)
    if (!parsed.success) return refuse('invalid', 'Correção inválida.')
    const seat = await findSeat({ id: userId }, roomCode)
    if ('ok' in seat) return seat
    const { room, playerId } = seat
    const gameState = room.gameState as TabooGameState | null
    if (room.status === 'WAITING' || !gameState) return GAME_NOT_RUNNING
    if (hostOf(room)?.id !== playerId) return NOT_HOST

    // 2. Only the last finished turn, the one the page was showing.
    const { turnNumber, index, outcome } = parsed.data
    const next = fix(gameState, turnNumber, index, outcome)
    if (!next) return refuse('conflict', 'Esse turno não pode mais mudar.')

    // 3. Save it and push the new score to everyone.
    return commitGame(room, next)
  })

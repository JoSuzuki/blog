import { shuffle } from './game'
import type { PlayedOutcome } from './game'

// "Só cartas": Tabu around a single phone. No room, teams or clock, only a
// deck and a count of what happened to its cards. Pure functions, like
// game.ts; the page keeps the state in the browser.

export interface SoloState {
  /** Card ids still to see; the last one is on the table. Never empty. */
  deck: number[]
  /** Cards played since the count was last cleared, oldest first. */
  results: Array<{ cardId: number; outcome: PlayedOutcome }>
}

const newDeck = (cardCount: number, random: () => number) =>
  shuffle(
    Array.from({ length: cardCount }, (_, id) => id),
    random,
  )

export const newSolo = (
  cardCount: number,
  random: () => number,
): SoloState => ({ deck: newDeck(cardCount, random), results: [] })

export const currentCard = (state: SoloState) =>
  state.deck[state.deck.length - 1]

export const countOf = (state: SoloState, outcome: PlayedOutcome) =>
  state.results.filter((r) => r.outcome === outcome).length

/** Counts the card on the table and shows the next; an empty deck starts over. */
export const playSolo = (
  state: SoloState,
  outcome: PlayedOutcome,
  cardCount: number,
  random: () => number,
): SoloState => {
  const cardId = currentCard(state)
  let deck = state.deck.slice(0, -1)
  if (deck.length === 0) {
    deck = newDeck(cardCount, random)
    // Not the same card twice in a row.
    if (deck[deck.length - 1] === cardId) deck.reverse()
  }
  return { deck, results: [...state.results, { cardId, outcome }] }
}

/** Takes the last card back, uncounted (a swipe the wrong way). */
export const undoSolo = (state: SoloState): SoloState => {
  const last = state.results.at(-1)
  if (!last) return state
  return {
    deck: [...state.deck.filter((id) => id !== last.cardId), last.cardId],
    results: state.results.slice(0, -1),
  }
}

/** Clears the count. The deck goes on, so the cards seen do not come back. */
export const clearSolo = (state: SoloState): SoloState => ({
  ...state,
  results: [],
})

const OUTCOMES: readonly unknown[] = ['correct', 'skipped', 'taboo']

/** The state saved in the browser, or null when it cannot be used. */
export const parseSolo = (
  saved: string | null,
  cardCount: number,
): SoloState | null => {
  if (!saved) return null
  const isCard = (id: unknown) =>
    Number.isInteger(id) && (id as number) >= 0 && (id as number) < cardCount
  try {
    const state = JSON.parse(saved) as SoloState
    return state.deck.length > 0 &&
      state.deck.every(isCard) &&
      state.results.every(
        (r) => isCard(r.cardId) && OUTCOMES.includes(r.outcome),
      )
      ? { deck: state.deck, results: state.results }
      : null
  } catch {
    return null
  }
}

/** How long a flick is taken to go on after the finger lifts, in ms. */
const FLICK_MS = 120

/** What a drag of (dx, dy) pixels means: left, right or up. Null: nothing yet. */
export const swipeOutcome = (
  dx: number,
  dy: number,
  threshold: number,
): PlayedOutcome | null => {
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (Math.abs(dx) < threshold) return null
    return dx < 0 ? 'taboo' : 'correct'
  }
  return dy <= -threshold ? 'skipped' : null
}

/**
 * What letting go means: where the card would get to at its speed (px/ms), so
 * a short flick counts, and flicking back towards the middle calls it off.
 */
export const releaseOutcome = (
  dx: number,
  dy: number,
  vx: number,
  vy: number,
  threshold: number,
): PlayedOutcome | null => {
  const outcome = swipeOutcome(
    dx + vx * FLICK_MS,
    dy + vy * FLICK_MS,
    threshold,
  )
  // The card must already be on that side, or a flick back would go across.
  return outcome && outcome === swipeOutcome(dx, dy, 10) ? outcome : null
}

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  addPlayer,
  buildDeck,
  createGame,
  endTurn,
  fixCard,
  passSpeaker,
  playCard,
  putSeenLast,
  removePlayer,
  seesCard,
  startTurn,
  winnerOf,
} from './game'
import type { TabooGameState } from './game'

// Run with `npm test`.

const random = () => 0.42
const game = (
  teams: [number[], number[]] = [
    [1, 2],
    [3, 4],
  ],
  rounds = 1,
) =>
  createGame({
    settings: { roundsPerPlayer: rounds, turnSeconds: 60 },
    teams,
    cardCount: 20,
    random,
  })

const playTurn = (
  state: TabooGameState,
  ...outcomes: Array<'correct' | 'skipped' | 'taboo'>
) => {
  let s = startTurn(state, 0, random)
  for (const o of outcomes) s = playCard(s, o, 0, random)
  return endTurn(s)
}

describe('Tabu rules', () => {
  it('gives every player of the bigger team the chosen number of turns', () => {
    assert.equal(
      game(
        [
          [1, 2],
          [3, 4],
        ],
        2,
      ).totalTurns,
      8,
    )
    assert.equal(
      game(
        [
          [1, 2, 5],
          [3, 4],
        ],
        1,
      ).totalTurns,
      6,
    )
  })

  it('alternates teams and rotates speakers inside each team', () => {
    let s = game(
      [
        [1, 2],
        [3, 4],
      ],
      2,
    )
    const speakers: number[] = []
    while (s.phase !== 'over') {
      speakers.push(s.speakerId)
      s = playTurn(s)
    }
    assert.deepEqual(speakers, [1, 3, 2, 4, 1, 3, 2, 4])
  })

  it('scores guessed cards up and buzzed cards down, for the speaking team', () => {
    let s = playTurn(game(), 'correct', 'correct', 'skipped', 'taboo')
    assert.deepEqual(s.scores, [1, 0])
    assert.equal(s.history[0].points, 1)
    // The card on the table at the buzzer counts nothing.
    assert.equal(s.history[0].results.at(-1)?.outcome, 'timeout')
    s = playTurn(s, 'taboo')
    assert.deepEqual(s.scores, [1, -1])
  })

  it('ends after the last turn with a winner, or a tie', () => {
    let s = game()
    s = playTurn(s, 'correct')
    s = playTurn(s)
    s = playTurn(s)
    assert.equal(winnerOf(s), null)
    s = playTurn(s, 'correct')
    assert.equal(s.phase, 'over')
    assert.equal(winnerOf(s), 'tie')
  })

  it('never deals the same card twice in a row and refills an empty deck', () => {
    let s = startTurn({ ...game(), deck: [7] }, 0, random)
    assert.equal(s.cardId, 7)
    assert.equal(s.deck.length, 0)
    s = playCard(s, 'correct', 0, random)
    assert.notEqual(s.cardId, 7)
    assert.ok(s.cardId !== null && s.cardId >= 0 && s.cardId < 20)
  })

  it('deals unseen cards first, then the ones seen longest ago', () => {
    const cards = Array.from({ length: 200 }, (_, i) => i)
    // 0-49 seen long ago, 50-99 lately, the rest never.
    const lastSeen = new Map(
      cards.slice(0, 100).map((id) => [id, id < 50 ? 1 : 2]),
    )
    const drawn = buildDeck(cards, lastSeen, Math.random).reverse()
    const sorted = (ids: number[]) => ids.slice().sort((a, b) => a - b)
    assert.deepEqual(sorted(drawn.slice(0, 100)), cards.slice(100))
    assert.deepEqual(sorted(drawn.slice(100, 150)), cards.slice(0, 50))
    assert.deepEqual(sorted(drawn.slice(150)), cards.slice(50, 100))
  })

  it('leaves the cards a late arrival has seen for last', () => {
    const s = putSeenLast({ ...game(), deck: [1, 2, 3, 4] }, new Set([4, 2]))
    assert.deepEqual(s.deck, [2, 4, 1, 3])
  })

  it('fixes a card of the last turn, and the score with it', () => {
    let s = playTurn(game(), 'correct', 'taboo')
    assert.deepEqual(s.scores, [0, 0])
    s = fixCard(s, 0, 1, 'correct') ?? s
    assert.deepEqual(s.scores, [2, 0])
    assert.equal(s.history[0].points, 2)
    // The card the clock caught can turn out to have been guessed.
    s = fixCard(s, 0, 2, 'correct') ?? s
    assert.deepEqual(s.scores, [3, 0])
    // Only the last turn, and only cards it had.
    assert.equal(fixCard(s, 0, 9, 'correct'), null)
    s = playTurn(s, 'correct')
    assert.equal(fixCard(s, 0, 0, 'taboo'), null)
    assert.deepEqual(fixCard(s, 1, 0, 'taboo')?.scores, [3, -1])
  })

  it('can change the winner by fixing the very last turn', () => {
    let s = game()
    for (let i = 0; i < 3; i++) s = playTurn(s)
    s = playTurn(s, 'taboo')
    assert.equal(winnerOf(s), 0)
    s = fixCard(s, 3, 0, 'correct') ?? s
    assert.equal(winnerOf(s), 1)
  })

  it('shows the card to the speaker and the other team only', () => {
    const s = startTurn(game(), 0, random)
    assert.equal(seesCard(s, 1), true)
    assert.equal(seesCard(s, 2), false)
    assert.equal(seesCard(s, 3), true)
    assert.equal(seesCard(s, null), false)
  })

  it('passes a turn that has not started to the next teammate', () => {
    const s = passSpeaker(game())
    assert.equal(s?.speakerId, 2)
    assert.equal(passSpeaker(game([[1], [3, 4]])), null)
  })

  it('takes late arrivals into the smaller team', () => {
    const s = addPlayer(
      game([
        [1, 2, 5],
        [3, 4],
      ]),
      9,
    )
    assert.deepEqual(s.teams[1], [3, 4, 9])
  })

  it('hands the turn on when the speaker leaves, and ends a game left without a team', () => {
    let s = removePlayer(game(), 1)
    assert.equal(s.speakerId, 2)
    s = removePlayer(startTurn(game(), 0, random), 1)
    assert.equal(s.phase, 'ready')
    assert.equal(s.speakerId, 3)
    s = removePlayer(removePlayer(game(), 3), 4)
    assert.equal(s.phase, 'over')
  })
})

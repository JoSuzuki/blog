import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  clearSolo,
  countOf,
  currentCard,
  newSolo,
  parseSolo,
  playSolo,
  releaseOutcome,
  swipeOutcome,
  undoSolo,
} from './solo'

const random = () => 0.42

describe('Só cartas', () => {
  it('shows every card once before any comes back', () => {
    let state = newSolo(20, random)
    const seen: number[] = []
    for (let i = 0; i < 20; i++) {
      seen.push(currentCard(state))
      state = playSolo(state, 'skipped', 20, random)
    }
    assert.equal(new Set(seen).size, 20)
    assert.equal(state.deck.length, 20)
    assert.notEqual(currentCard(state), seen.at(-1))
  })

  it('counts, takes back and clears', () => {
    const start = newSolo(20, random)
    const one = playSolo(start, 'correct', 20, random)
    const two = playSolo(one, 'taboo', 20, random)
    assert.equal(countOf(two, 'correct'), 1)
    assert.equal(countOf(two, 'taboo'), 1)
    assert.deepEqual(undoSolo(two), one)
    assert.deepEqual(undoSolo(undoSolo(two)), start)
    assert.deepEqual(undoSolo(start), start)
    assert.deepEqual(clearSolo(two), { deck: two.deck, results: [] })
  })

  it('takes a card back after the deck was shuffled again', () => {
    const last = { deck: [3], results: [] }
    const undone = undoSolo(playSolo(last, 'correct', 5, random))
    assert.equal(currentCard(undone), 3)
    assert.equal(undone.deck.length, 5)
  })

  it('only takes back a saved state it can use', () => {
    const state = playSolo(newSolo(9, random), 'taboo', 9, random)
    assert.deepEqual(parseSolo(JSON.stringify(state), 9), state)
    for (const bad of [
      null,
      'x',
      'null',
      '{"deck":[],"results":[]}',
      '{"deck":[9],"results":[]}',
      '{"deck":[1],"results":[{"cardId":1,"outcome":"?"}]}',
    ])
      assert.equal(parseSolo(bad, 9), null)
  })

  it('reads swipes', () => {
    assert.equal(swipeOutcome(-120, 30, 100), 'taboo')
    assert.equal(swipeOutcome(120, -30, 100), 'correct')
    assert.equal(swipeOutcome(30, -120, 100), 'skipped')
    assert.equal(swipeOutcome(0, 300, 100), null)
    assert.equal(swipeOutcome(60, 0, 100), null)
  })

  it('counts a flick, and lets one back call it off', () => {
    assert.equal(releaseOutcome(40, 0, 0.8, 0, 100), 'correct')
    assert.equal(releaseOutcome(40, 0, 0.1, 0, 100), null)
    assert.equal(releaseOutcome(150, 0, -1, 0, 100), null)
    assert.equal(releaseOutcome(30, 0, -2, 0, 100), null)
  })
})

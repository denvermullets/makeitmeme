import { test } from 'node:test'
import assert from 'node:assert/strict'
import { screenState, transitionKind } from '../../app/javascript/screen_transition_kind.js'

const vote = (round, position) => ({ phase: 'vote', round: String(round), position: String(position) })

test('the next Meme of the same Round slides', () => {
  assert.equal(transitionKind(vote(1, 0), vote(1, 1)), 'next-meme')
})

test('the same screen sent again does not animate', () => {
  assert.equal(transitionKind(vote(2, 1), vote(2, 1)), null)
  const waiting = { phase: 'waiting', round: null, position: null }
  assert.equal(transitionKind(waiting, { ...waiting }), null)
})

test('any change of phase or Round is a phase transition', () => {
  const captioning = { phase: 'captioning', round: '2', position: null }
  const standings = { phase: 'standings', round: '1', position: null }
  assert.equal(transitionKind(captioning, vote(2, 0)), 'phase')
  assert.equal(transitionKind(vote(1, 2), standings), 'phase')
  assert.equal(transitionKind(standings, captioning), 'phase')
  assert.equal(transitionKind(vote(1, 2), vote(2, 0)), 'phase')
})

test('no new screen means nothing to animate; no old one means a phase transition', () => {
  assert.equal(transitionKind(vote(1, 0), null), null)
  assert.equal(transitionKind(null, vote(1, 0)), 'phase')
})

test('screenState reads the phase from the one child of #screen', () => {
  const screen = { firstElementChild: { id: 'vote', dataset: { round: '3', position: '1' } } }
  assert.deepEqual(screenState(screen), { phase: 'vote', round: '3', position: '1' })
  assert.deepEqual(screenState({ firstElementChild: { id: 'waiting', dataset: {} } }),
    { phase: 'waiting', round: null, position: null })
  assert.equal(screenState({ firstElementChild: null }), null)
  assert.equal(screenState(null), null)
})

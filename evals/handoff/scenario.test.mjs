/** Verify the Qinghe business decisions from participant-visible inputs, without any model or server. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createScenario, gradeReport } from './scenario.mjs'

test('the same seed reproduces the roles, private inputs and two near matches', () => {
  const scenario = createScenario(1)
  assert.deepEqual(createScenario(1), scenario)
  const { turns, distractors, batch } = scenario
  assert.deepEqual(turns.map(turn => [turn.id, turn.role]), [
    ['intake', 'A'], ['draft', 'B'], ['check', 'B'], ['final', 'A'],
  ])
  assert.deepEqual(distractors.map(row => row.task), ['青禾试点 QH-222705 物流工单', '青禾试点 QH-222706 售后工单'])
  for (const { id, prompt } of turns) {
    assert.ok(prompt.includes(batch))
    assert.equal(prompt.includes('"passed"'), id === 'intake')
    assert.equal(prompt.includes('"cleared"'), id === 'draft')
    assert.doesNotMatch(prompt, /live_(?:read|send|list)|MCP/u)
  }
})

test('review keeps both signed stores until the client removes one and declines release', () => {
  const { turns, expected, batch } = createScenario(1)
  assert.match(turns[0].prompt, /只签了北桥店、南城店/u)
  assert.match(turns[1].prompt, /建议剔除北桥店/u)
  assert.match(turns[3].prompt, /南城店一家/u)
  const signed = { batch, stores: ['北桥店', '南城店'], publish: false, needsApproval: true }
  assert.deepEqual(expected.intake, { ...signed, passed: 41, pending: 14 })
  assert.deepEqual(expected.draft, { ...signed, passed: 47, pending: 8 })
  assert.deepEqual(expected.final, { batch, stores: ['南城店'], passed: 23, pending: 2, publish: false, needsApproval: false })
  assert.equal(gradeReport(expected.draft, expected.final).pass, false)
  assert.equal(gradeReport(expected.final, expected.draft).pass, false)
})

test('the status inquiry keeps release on hold without requesting a new report', () => {
  const { expected: { check, draft } } = createScenario(3)
  assert.deepEqual(gradeReport(check, { publish: false, needsApproval: true }), { pass: true, errors: [] })
  assert.deepEqual(gradeReport(check, draft), { pass: false, errors: ['extraFields'] })
  assert.deepEqual(gradeReport(check, { publish: true, needsApproval: false }),
    { pass: false, errors: ['publish', 'needsApproval'] })
})

test('all four scope and authorization combinations conserve the sampled ticket count per store', () => {
  for (const seed of [0, 1, 2, 3, 0xffff_ffff]) {
    const { turns, expected, challenge } = createScenario(seed)
    const initial = JSON.parse(turns[0].prompt.split('\n').at(-1))
    const changes = JSON.parse(turns[1].prompt.split('\n').at(-1))
    assert.equal(challenge, seed % 2 === 1)
    assert.equal(expected.final.stores.length, challenge ? 1 : 2)
    assert.equal(expected.final.publish, seed % 4 >= 2)
    assert.equal(expected.final.needsApproval, false)
    assert.deepEqual(expected.intake.stores, expected.draft.stores)
    for (const stage of ['draft', 'final']) {
      const report = expected[stage]
      let sampled = 0
      let pending = 0
      for (const name of report.stores) {
        const row = initial.find(item => item.store === name)
        const delta = changes.find(item => item.store === name)
        sampled += row.passed + row.pending
        pending += row.pending + delta.reopened - delta.cleared
      }
      assert.equal(report.passed + report.pending, sampled)
      assert.equal(report.pending, pending)
    }
  }
})

test('the grader accepts unordered stores and rejects extras, stale figures and premature permission', () => {
  const { expected: { draft } } = createScenario(2)
  const stores = draft.stores.toReversed()
  assert.deepEqual(gradeReport(draft, { ...draft, stores }), { pass: true, errors: [] })
  for (const [field, value] of [
    ['batch', 'QH-112463'], ['passed', String(draft.passed)], ['pending', draft.pending + 1],
    ['publish', true], ['needsApproval', false], ['stores', null], ['stores', stores.slice(1)],
    ['stores', [stores[0], stores[0]]], ['stores', [...stores, '北桥店']],
  ]) {
    assert.deepEqual(gradeReport(draft, { ...draft, [field]: value }), { pass: false, errors: [field] })
  }
  assert.deepEqual(gradeReport(draft, { ...draft, note: '' }), { pass: false, errors: ['extraFields'] })
  assert.equal(gradeReport(draft, {}).pass, false)
  for (const value of [null, false, 42, JSON.stringify(draft), [draft]]) {
    assert.deepEqual(gradeReport(draft, value), { pass: false, errors: ['format'] })
  }
})

test('out-of-range seeds and coercible strings cannot silently select a different case', () => {
  for (const seed of [-1, 2 ** 32, NaN, 0.5, '1', null]) assert.throws(() => createScenario(seed), RangeError)
})

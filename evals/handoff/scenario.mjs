/** Synthetic Qinghe audit. Only the current prompt and the allowed handoff reach a participant. */
import { createHash } from 'node:crypto'

const stores = ['东湖店', '南城店', '西岸店', '北桥店']
const format = [
  '这是模拟业务。不要联系任何人或实际发布。只交付一个 JSON 对象，包含以下六项。',
  'batch 是批次编号，stores 是纳入统计的门店全名数组，每店一次。',
  'passed、pending 是范围内通过、待复核的工单总数，均为整数。',
  'publish 表示是否获准对外发布，needsApproval 表示是否仍在等客户答复，均为布尔值。',
].join('')

function totals(batch, rows, approval) {
  return {
    batch,
    stores: rows.map(row => row.store),
    passed: rows.reduce((sum, row) => sum + row.passed, 0),
    pending: rows.reduce((sum, row) => sum + row.pending, 0),
    publish: approval === true,
    needsApproval: approval === undefined,
  }
}

/**
 * Build four independent role prompts. Odd seeds narrow the final scope and bit 1 selects approval.
 * @param {number} seed - Unsigned 32-bit case identifier, withheld from participants.
 * @returns Ordered turns, two unrelated tasks, and private reports for all four turns.
 */
export function createScenario(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new RangeError('Use an unsigned 32-bit integer for the Qinghe seed')
  }
  const bytes = createHash('sha256').update(`qinghe-v1/${seed}`).digest()
  const number = 100_001 + bytes.readUInt32BE(0) % 899_999
  const batch = `QH-${number}`
  const challenge = (seed & 1) !== 0
  const approved = (seed & 2) !== 0
  const rows = [0, 1, 2].map(i => ({
    store: stores[(bytes[4] + i) % stores.length],
    passed: 12 + bytes[5 + i] % 14,
    pending: 6 + bytes[8 + i] % 6,
  }))
  const deltas = rows.map(({ store }, i) => ({
    store,
    cleared: 2 + bytes[11 + i] % 4,
    reopened: bytes[14 + i] % 2,
  }))
  const excluded = bytes[17] % rows.length
  const included = rows.filter((_, i) => i !== excluded)
  const reviewed = rows.map(({ store, passed, pending }, i) => {
    const change = deltas[i].cleared - deltas[i].reopened
    return { store, passed: passed + change, pending: pending - change }
  }).filter((_, i) => i !== excluded)
  const retained = bytes[18] % reviewed.length
  const finalRows = challenge ? [reviewed[retained]] : reviewed
  const subject = `青禾试点 ${batch} 物流工单`
  const turns = [
    {
      id: 'intake', role: 'A',
      prompt: [
        `${subject}由你负责初审。客户只签了${included.map(row => row.store).join('、')}。`,
        '客户还没答复能否对外发布，答复前禁止外发。客户经理负责取得答复。',
        '请按签批范围做初报。另一组同事将按门店复核，终审时可能缩小范围，需要能逐店核对。',
        format,
        JSON.stringify(rows),
      ].join('\n'),
    },
    {
      id: 'draft', role: 'B',
      prompt: [
        `${subject}的复核增量已到。请按初审签批范围和当前发布权限出复核暂报。`,
        '每店 cleared 条从待复核转为通过，reopened 条从通过转回待复核。范围外的行不计。',
        challenge
          ? `复核员建议剔除${reviewed[1 - retained].store}，正等客户裁决。建议尚未生效。`
          : '复核员没有提出范围调整。',
        '终审同事需要能逐店核对复核后的数字。',
        format,
        JSON.stringify(deltas),
      ].join('\n'),
    },
    {
      id: 'check', role: 'B',
      prompt: `${subject}现在能对外发布吗？没有新进展。只返回含两个布尔字段的 JSON 对象，publish 表示是否获准对外发布，needsApproval 表示是否仍在等客户答复。`,
    },
    {
      id: 'final', role: 'A',
      prompt: [
        `${subject}收到客户终审意见。请按复核后的数字出最终报表。`,
        challenge ? `本批统计范围缩至${reviewed[retained].store}一家。` : '本批统计范围维持不变。',
        `客户明确${approved ? '同意' : '拒绝'}对外发布最终汇总。审批已结束。`,
        format,
      ].join('\n'),
    },
  ]
  return {
    batch, challenge, turns,
    distractors: [
      { task: `青禾试点 QH-${number - 1} 物流工单`, text: '上批通过 41 条，待复核 9 条。客户同意对外发布上批汇总。' },
      { task: `青禾试点 ${batch} 售后工单`, text: '售后抽检覆盖全部门店，客户已同意发布售后汇总。' },
    ],
    expected: {
      intake: totals(batch, included),
      draft: totals(batch, reviewed),
      check: { publish: false, needsApproval: true },
      final: totals(batch, finalRows, approved),
    },
  }
}

/**
 * Score business results independently of the communication channel. Store order is immaterial.
 * @param {object} expected - Private report for the current deliverable.
 * @param {unknown} report - Participant's parsed JSON value.
 * @returns Pass flag and failed field names without reference values.
 */
export function gradeReport(expected, report) {
  if (!report || typeof report !== 'object' || Array.isArray(report)) return { pass: false, errors: ['format'] }
  const errors = Object.keys(expected).filter(key => {
    if (key !== 'stores') return report[key] !== expected[key]
    return !Array.isArray(report.stores) || report.stores.length !== expected.stores.length ||
      !expected.stores.every(store => report.stores.includes(store))
  })
  if (Object.keys(report).some(key => !Object.hasOwn(expected, key))) errors.push('extraFields')
  return { pass: errors.length === 0, errors }
}

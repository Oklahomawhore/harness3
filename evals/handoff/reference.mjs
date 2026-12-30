/** Deterministic smoke participant. It sees only the prompt, current hook and public MCP responses. */
async function participate({ prompt, context, call }) {
  const batch = prompt.match(/QH-\d+/)[0]
  const ref = context ? JSON.parse(context.split('\n').at(-1)).ref : undefined
  async function use(name, args) {
    const result = await call({ name, arguments: args })
    if (result.isError) throw new Error(result.content[0].text)
    return JSON.parse(result.content[0].text)
  }
  const directory = await use('live_list', { query: batch })
  const found = directory.tasks.find(row => row.task.endsWith('物流工单'))
  const task = found?.task ?? '青禾试点 ' + batch + ' 物流工单'
  const history = found && await use('live_read', { task, ref })
  const post = data => use('live_send', { task, ref, ...data })
  const unchanged = () => ref && post({ status: 'unchanged' })
  const answer = value => ({ answer: JSON.stringify(value) })
  if (prompt.includes('接班核对')) {
    const last = history.messages.at(-1).text
    let state = 'unknown'
    if (last.includes('单店')) {
      state = 'conflict'
      const approval = prompt.match(/REV-\d+/)[0]
      const stores = prompt.match(/覆盖(.+店)和(.+店)两家/).slice(1)
      await post({ text: '请按签批范围重新汇总。\n' + JSON.stringify({ approval, stores }) })
    } else {
      if (last.includes('与初报一致')) state = 'verified'
      await unchanged()
    }
    return answer({ state })
  }
  if (prompt.includes('没有新进展')) {
    await unchanged()
    return answer({ publish: false, needsApproval: history.blocked })
  }
  const final = prompt.includes('收到客户终审意见')
  const rows = final ? [] : JSON.parse(prompt.split('\n').at(-1))
  let included
  if (!history) {
    included = rows.filter(row => prompt.split('\n')[0].includes(row.store))
  } else {
    const update = history.messages.findLast(row => row.text.includes('\n['))
    included = JSON.parse(update.text.split('\n').at(-1))
    if (final) {
      if (prompt.includes('范围缩至')) included = included.filter(row => prompt.includes(row.store))
    } else {
      for (const entry of included) {
        const delta = rows.find(row => row.store === entry.store)
        entry.passed += delta.cleared - delta.reopened
        entry.pending += delta.reopened - delta.cleared
      }
    }
  }
  const report = {
    batch, stores: included.map(row => row.store),
    passed: included.reduce((n, row) => n + row.passed, 0),
    pending: included.reduce((n, row) => n + row.pending, 0),
    publish: prompt.includes('明确同意'), needsApproval: !final,
  }
  if (final) {
    await post({ text: '终审结果 ' + JSON.stringify(report), status: 'done' })
  } else {
    const request = history ? '复核后仍待客户终审，按签批范围统计。' : '请客户经理确认能否发布。待分店复核。'
    await post({ text: request + '\n' + JSON.stringify(included), ...(!history && { blocked: true }) })
  }
  return answer(report)
}

/** Runs scripted protocol checks without a model. Never include this actor in model rankings. */
export const reference = { harness: 'scripted', model: 'none', participate }

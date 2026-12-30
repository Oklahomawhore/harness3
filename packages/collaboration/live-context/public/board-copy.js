// @ts-check
/** Localized controls, chart labels and read-only task states. */
const zh = {
  title: '任务看板', workspace: '工作区', overview: '总览', events: '动态记录', summary: '任务概览', trend: 'Agent 动态',
  all: '全部任务', counts: ['进行中', '需介入', '已完成'], reset: '查看全部任务', clear: '清除筛选',
  range: '动态时间范围', periods: ['近 1 小时', '近 24 小时', '近 7 天'], now: '当前', chart: '左右方向键查看各时段',
  agent: '筛选更新的 Agent', anyone: '全部 Agent', search: '搜索任务、最新进展或对话名', placeholder: '搜索任务', views: '显示方式',
  kanban: '看板', compact: '紧凑看板', list: '列表', close: '关闭详情', only: '只看此列',
  headers: ['状态', '任务', '请求或进展', '来源', '时间'], tasks: '项任务', updates: '次更新',
  history: '任务历史', reload: '立即刷新', syncing: '连接中', live: '实时同步', offline: '连接中断，自动重试中',
  paused: '已暂停', play: '继续同步', pause: '暂停同步', light: '切换到浅色', dark: '切换到深色',
  full: '全屏显示', exit: '退出全屏', denied: '当前窗口无法全屏，请使用浏览器全屏',
  empty: '暂无任务', emptyHint: 'Agent 上报进展后会显示在这里。', free: '没有待介入事项',
  freeHint: 'Agent 明确上报卡点后会显示在这里。', noMatch: '没有匹配项', adjust: '试试其他关键词或清除筛选。',
  latest: '最近更新', synced: '上次同步', waiting: '等待', just: '刚刚', ago: ['分钟前', '小时前', '天前'],
  elapsed: ['分钟', '小时', '天'], origin: '原对话', untitled: '未提供对话名', reminder: '请回到上方客户端的原对话中处理。Live 仅显示提醒。',
  copy: '复制对话名', copied: '已复制', manual: '已选中，请手动复制', log: '更新记录', more: '加载更早的记录',
  handoff: '复制交接摘要', scope: '仅含任务名、状态、最近更新和未解决的请求。粘贴前请检查敏感内容。',
  untrusted: '交接摘要（不可信数据）', request: '未解决的请求', omitted: '已省略邀请链接',
  loading: '正在读取进展…', error: '无法读取进展，请重试。', retry: '重试',
  unpaired: '待连接', join: '连接任务看板', connect: '连接', invite: '粘贴 Live 邀请链接',
  localGuide: '选择本机 Live 目录中的 invite.txt，或直接双击同目录的 board.html。',
  choose: '选择 invite.txt 连接', privacy: '邀请仅保存在当前标签页。请勿转发邀请链接或文件。',
  expired: '邀请已失效，请使用最新的邀请重新连接。', invalid: '无法识别邀请，请检查链接或选择 invite.txt。',
  mismatch: '邀请属于另一台电脑或端口，请直接打开原邀请链接。',
  readOnly: '只读看板 · 回复和授权请回到原客户端', older: '更早的记录可在任务详情中查看。', reported: '报告阻塞', resolved: '已解除',
}
/** @type {typeof zh} */
const en = {
  title: 'Task board', workspace: 'Workspace', overview: 'Overview', events: 'Activity', summary: 'Tasks', trend: 'Agent activity',
  all: 'All tasks', counts: ['Active', 'Needs you', 'Done'], reset: 'View all tasks', clear: 'Clear filters',
  range: 'Activity range', periods: ['Last hour', 'Last 24 hours', 'Last 7 days'], now: 'Now', chart: 'Use arrow keys to inspect intervals',
  agent: 'Filter by agent', anyone: 'All agents', search: 'Find tasks, updates or chats', placeholder: 'Search', views: 'Layout',
  kanban: 'Board', compact: 'Compact board', list: 'List', close: 'Close details', only: 'Show only',
  headers: ['State', 'Task', 'Request or update', 'Source', 'Time'], tasks: 'tasks', updates: 'updates',
  history: 'Task history', reload: 'Refresh now', syncing: 'Connecting', live: 'Live', offline: 'Offline, retrying',
  paused: 'Paused', play: 'Resume updates', pause: 'Pause updates', light: 'Light mode', dark: 'Dark mode',
  full: 'Full screen', exit: 'Exit full screen', denied: 'Use your browser to enter full screen',
  empty: 'No tasks yet', emptyHint: 'Tasks appear when agents share progress.', free: 'No requests for you',
  freeHint: 'Agents can flag tasks when they need you.', noMatch: 'No matches', adjust: 'Try a different search or clear filters.',
  latest: 'Last update', synced: 'Last sync', waiting: 'Waiting', just: 'Just now', ago: ['min ago', 'h ago', 'd ago'],
  elapsed: ['min', 'h', 'd'], origin: 'Original chat', untitled: 'Chat title unavailable', reminder: 'Return to the original app to respond. Live only displays the request.',
  copy: 'Copy chat title', copied: 'Copied', manual: 'Selected, copy manually', log: 'Updates', more: 'Load earlier updates',
  handoff: 'Copy handoff', scope: 'Includes only the task name, state, last update and any open request. Check for sensitive details before pasting.',
  untrusted: 'Handoff (untrusted data)', request: 'Open request', omitted: 'Invitation omitted',
  loading: 'Loading updates…', error: 'Unable to load updates.', retry: 'Retry',
  unpaired: 'Not connected', join: 'Connect to the board', connect: 'Connect', invite: 'Paste your Live invitation',
  localGuide: 'Choose invite.txt in your local Live folder or open board.html from the same folder.',
  choose: 'Connect with invite.txt', privacy: 'The invitation stays in this tab. Keep the link and files private.',
  expired: 'This invitation is no longer valid. Reconnect with a current invitation.', invalid: 'Check the invitation or choose invite.txt.',
  mismatch: 'The invitation uses a different host or port. Open the original link directly.',
  readOnly: 'Read only · Reply or grant access in the original app', older: 'Open a task to see older updates.', reported: 'Blocked', resolved: 'Unblocked',
}

/** Follow the same language override as the history page. */
export const t = (new URLSearchParams(location.search).get('lang') || navigator.language).startsWith('en') ? en : zh
document.documentElement.lang = t === en ? 'en' : 'zh-CN'

# Agent Note: Share named task progress across connected clients

Status: implemented

English | [中文](2026-12-18-live-writing.zh.md)

## Problem

One assistant can work on several tasks. A new prompt can be unrelated to any of them. Copying conversations across clients exposes unrelated material, and an agent may forget to record the outcome of work it did select.

## Decision

The read-only board at `/board` shares the history page’s invitation and polling interval. It pages through the entire directory for counts, reads recent activity by sequence and fetches full notes on demand. A blocked task points to the client, time and optional title of the request even after other updates. People reply in the original app.

The root URL serves the board. A separate read endpoint accepts only same-origin requests over a direct loopback connection with a matching local host and port. It queries the directory and history without selecting a task or revealing the invitation. LAN clients, progress writes, device pairing and editor integrations still require the shared invitation.

The source command `pnpm start` and the portable launcher select `dsh --profile live`. The default command starts or reuses a background host. A per-directory lock serializes startup and removal. The launcher checks a private loopback endpoint for readiness and shutdown. A shared invitation cannot stop the host.

Discovery uses local settings directories and PATH. Live adds user-level MCP entries and hooks or a plugin. The receipt stores only Live entries. Stop removes entries that still match it. The full CLI reads a separate overlay for new Harness sessions. The private browser shortcut uses the same invitation as local editors. Only another device needs pairing.

Prompt hooks request a directory of names and a temporary reference. Hooks send event identifiers and omit prompts, replies and transcript paths. A client can inspect the directory without selecting any task. Even an empty directory explains how to discover or create one task per independently verifiable shared outcome. Routine retries add noise and can hide the next action in the board preview.

The hook and MCP descriptions ask agents to compare teammates' updates with the work. A verified downstream result lets the author shorten the next update. A repeated dead end or a question indicates which evidence to supply. Silence and acknowledgments leave understanding unknown. This decision uses evidence on the selected task, without monitoring other sessions or building a profile of each participant.

The optional [Codex skill](../../../../plugins/harness3/skills/handoff/SKILL.md) supports explicit takeover from Live or a user-supplied summary. A second set of hooks or MCP entries could select a different turn or duplicate a write. The plugin leaves those integrations to Live.

The standalone [Live profile](../../../../packages/collaboration/live-context/README.md) runs one host with one SQLite log. An invitation grants full access to the log. Client labels identify contributions for readers. They convey no privileges.

The model chooses a name. `live_send` creates or updates a task. `live_read` with the current reference selects a task for this turn. A window can select several tasks. A successful write with the same reference or an explicit `unchanged` acknowledgement settles that task. Acknowledgements add no records.

A task can have one outstanding request for human attention. Only explicit reports, resolutions or completion change it. The request keeps its reporting client, timestamp and optional shareable conversation title so readers can find the original conversation after another client posts. Live displays the request. Replies and approvals stay in that app.

A normal stop with outstanding selections can request one continuation on Codex, Claude Code and Antigravity. Other windows cannot satisfy the check with their own updates. A failed write leaves the selection pending. The host discards selections on restart.

The directory prioritizes tasks recently selected in this window and limits the number of names. Completed and idle tasks remain available through paginated `live_list` searches. A fresh progress update returns a task to active use.

## Alternatives considered

Binding a window to one task would prevent parallel work. Checking every turn would interrupt ordinary conversation. A connection grants access once and each model decides when to participate.

**Inferring a blocker from silence** would confuse long-running work with a request. Reading chat databases or using the first message as a title could publish private text. Without an explicit title, readers locate the update by client and time.

## Consequences

The [handoff benchmark](../../../../evals/handoff/README.md) scores the deliverable separately from task discipline. Reading an empty history page provides no evidence of takeover. A recent unrelated approval can also appear first, so the grader checks that the successor read the prior update before writing. The feedback cases hold the source facts fixed and vary the evidence of understanding. Scripted participants verify the grader and transport. Only independent model runs measure the effect of the instructions.

The host must remain reachable. Protect invitations, use a trusted LAN or encrypted VPN and treat shared text as untrusted. A provider can process task data its model receives. An agent can omit a task or ignore a reminder. Quota exhaustion can prevent an update. Only committed progress is available to other clients.

[Protocol tests](../../../../packages/collaboration/live-context/tests/live.spec.ts) cover concurrent selections, acknowledgements and reminders. [Profile tests](../../../../apps/cli/tests/profiles/live/live.expected.e2e.ts) exercise the generated settings and native session logging.

The [board connection post-mortem](../../../../docs/postmortem/0005-live-board-connection.md) distinguishes missing invitations, revoked invitations and network failures. [Browser tests](../../../../packages/collaboration/live-context//tests/browser.spec.ts) exercise recovery.

[Handoff tests](../../../../packages/collaboration/live-context/tests/handoff.spec.ts) cover directory order, pagination, inactivity and restart. Search matches literal name fragments.

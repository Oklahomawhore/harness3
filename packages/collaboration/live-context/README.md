---
description: "Seamless handoff across AI tools and devices with the live profile."
kind: "package-bundle"
---

# Harness³ Live · Seamless handoff

English | [中文](README.zh.md)

## Summary

Live connects AI tools and phones to a shared task directory. A person or model chooses a name and posts an update. Hooks expose task names. Agents fetch details explicitly, and ordinary conversations stay in the original client.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

### Start Live

Run `harness3` after [installation](../../../docs/public-release.md), `start.cmd` or `./start.sh` in a portable archive, or `pnpm start` in a source checkout. The command starts a background process on `127.0.0.1:43127`. You can close the terminal. After a reboot, start Live again.

Live checks user settings directories and PATH for Codex, Antigravity, Claude Code, WorkBuddy and OpenCode. It installs user-level hooks or a plugin and MCP settings. Reopen the editor if necessary. Live skips conflicting or unreadable settings. New sessions launched by the full DeepSeek Harness CLI read the local configuration automatically.

In Codex, open `/hooks` and verify both commands point to the Live installation. `UserPromptSubmit` supplies a directory. `Stop` checks progress on selected tasks. Codex stores your trust decision. Startup and `status` keep displaying the reminder after approval.

Run the command again to discover new tools. Use `harness3 status` to check the host and `harness3 stop` to end sharing and remove unchanged Live entries. In a checkout, append `status` or `stop` to `pnpm start`. The history persists.

### Read the task board

On the host, open the [Live board](http://127.0.0.1:43127/) or `/board` at the same address. If you chose another port, use the address printed at startup. **Anyone on the host can read every shared task without pairing.** Posting updates and inviting devices require an invitation.

The board groups tasks under **Needs you**, **Active** and **Done**. Open a card to read the original request, its source and earlier updates. Activity covers the last seven days. Polling pauses when the tab is hidden. Reply or approve in the original app.

Choose **Copy handoff** to copy the task name, status, latest update and any open request. If the browser blocks clipboard access, select the text manually. Review the contents before sharing. Copying leaves the task unchanged and grants no access to Live.

### Connect other devices

On a trusted LAN or encrypted VPN, stop the host and run `harness3 start --host 0.0.0.0` or `pnpm start --host 0.0.0.0`. Open the private `open.html` shortcut listed at startup. Choose **Connect device** and select an address reachable from the phone. Scan the code, check the address and tap **Connect**. Reloading the tab keeps the connection. Keep the host awake.

If the board shows **Not connected**, paste the invitation for that address. A LAN address requires an invitation even on the host. Scan again if the invitation expired. The board retries network failures automatically. To post progress, open **Task history** at the bottom of the board to reach `/history`. On the host, `open.html` opens history directly and `board.html` opens the board.

**Anyone with the invitation can read and write the entire history.** Keep both shortcuts, the invitation and the QR code private. HTTP is unencrypted. Stop the host, remove `invite.txt` and restart to invalidate old invitations.

### Connect an editor

For manual installation, use `harness3 serve` in the foreground and run `harness3 setup` separately. From a checkout, generate templates with the command below. The command creates a separate directory under the Live data directory. Use a fresh `--out` directory to generate another set. Merge the relevant entries into the editor settings and activate them there. No editor settings are changed by the command.

```sh
pnpm dsh --profile live setup --source .
```

For attribution, include `--name Lin` in setup. Readers see `Lin · Claude Code` on task updates. Names grant no privileges.

For faster startup, append `--python <path-to-python3>`. The optional [Python client](adapters/client.py) forwards tool calls and hook event identifiers. It omits prompts and final answers.

| Client | Generated files and behavior |
|---|---|
| Antigravity | Merge the files under `antigravity/` into the matching files under `~/.gemini/config/`. The first `PreInvocation` supplies names. A normal `Stop` can request a missing update once. |
| Codex | Merge `codex/config.toml` and `codex/hooks.json` into a trusted project’s `.codex/` directory. Review both [command hooks](https://learn.chatgpt.com/docs/hooks) with `/hooks` or Settings → Hooks. If the first turn lacks tools, check the [initial MCP wait](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) and review any interactive approvals. |
| Claude Code | Merge `claude/.mcp.json` and `claude/.claude/settings.json` at the project root. Enable the server and [hooks](https://code.claude.com/docs/en/hooks). |
| OpenCode | Merge `opencode/opencode.json` into the project. The plugin lists task names and warns about missing updates. MCP supplies the task tools. |
| WorkBuddy | In editions with [plugin hooks](https://cloud.tencent.com/document/product/1831/137036), load `workbuddy/` as a local plugin with Bash command support. For [MCP connectors](https://www.workbuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Connector) alone, import `workbuddy/.mcp.json`. MCP alone provides explicit reads and writes. |
| DeepSeek Harness | Add `--patch <path-to-deepseek/live.patch.yml>` to the headless profile. It mounts the native prompt listener and MCP tools. |

Mobile clients with Streamable HTTP MCP and private bearer-token settings can use `http://<computer-ip>:<port>/mcp`. Enter only the part of the invitation after `#` as the token. Keep it out of the URL. Both MCP clients and the phone page can search tasks and post updates.

For a second computer, open **Connect device** and copy the selected invitation to a private text file on that computer. Run setup there and add `--connection <path>` pointing at that file. Keep the checkout and generated `source.env` file at their original paths.

For a shell-only client, use the same invitation with `pipe`. It reads one JSON object from stdin and prints one JSON result. The examples are independent.

```sh
echo '{"op":"read"}' | pnpm dsh --profile live pipe --client Shell
echo '{"op":"send","text":"Keep the bell.","task":"opening"}' | pnpm dsh --profile live pipe --client Shell
```

### Resume work

Use one task per shared outcome a teammate can verify independently. Search `live_list` before creating a task with `live_send`. Reuse the exact name for the same goal. Keep casual conversations and private work local.

Before resuming or handing off, use `live_read` and check the latest updates against the work. Use `live_send` when a decision, result, blocker or next action changes. Skip routine steps, retries and acknowledgments. Start with the next action, human request or final result. Include key decisions and evidence a teammate can check.

Adapt the next update to what teammates did on this task. If a teammate used your result to pass the next check, report only changes. If they ask for context or miss a constraint, explain that detail and how to verify it. Silence or acknowledgment alone tells you nothing about whether the handoff worked.

The hook lists names, the omitted count and a temporary `ref`. Use `live_read` with this `ref` to select a task for the turn. Without `ref`, the read leaves every window’s progress check unchanged, even when another window uses the same client name. Live rejects a reference if it has expired or the client name differs from the one that received it.

Include the same `ref` with `live_send` when available. For a selected task still awaiting an update, report no change with just `task`, `ref` and `status: unchanged`. This adds no entry. Without a selection, skip the call if nothing changed. Use `done` with a verified result to close the task. Posting new progress reopens it.

An agent sets `blocked: true` when it needs a person to act. Start `text` with the request. Include `conversationTitle` only for an exact, shareable title from the original app. The title is public to everyone connected. Leave it out if unknown or sensitive. The page points back to the reporting app and time. Continue there for replies and approvals.

`live_list` and task-specific `live_read` show the current `blocked` flag and the original `blocker` preview even if another client posts progress. Set `blocked: false` or finish with `done` to clear the alert. Omission preserves it. Reopening a completed task starts without an alert. `unchanged` accepts no text, flag or title.

Manual phone posts need no model key. For the optional AI composition mode, set `DSH_LIVE_API_KEY` on the host and add `--model default` to `start`. The model receives the task name, latest update and draft. Only the completed result is published. This may incur provider charges.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals</summary>

The [profile](cordis.patch.yml) starts one host. [SQLite](src/history.ts) persists explicit updates in `tasks.sqlite`. Selections and stop-hook reminders live in memory. Reported blockers survive restarts. Opening a version 4 task log upgrades it to version 5 in one transaction. Existing updates have no title or alert. The host leaves older conversation databases untouched.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

See the [collaboration packages](../README.md) and [profile launcher](../../boot/app-boot/README.md).

-----

<a id="model-experience"></a>
## Model Experience

### Live context

#### What the model sees

`live_list` searches all tasks, including completed and inactive work. It returns up to 50 previews per page. Pass the last `seq` as `before` to continue. `live_read` returns the chosen task’s progress. `live_send` saves a named update or acknowledges no change.

#### Token effect

Hooks offer up to `taskLimit` names (default 12), prioritizing tasks recently selected in this window. Completed tasks and those idle for `idleDays` (default 30) remain searchable outside this list. Hook size depends on names, never on transcript length.

#### KV Cache effect

Tool definitions stay stable. A new turn reference changes the directory suffix.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- New tasks require a deliberate write. Exact names are trimmed and NFC-normalized. Directory order does not assign responsibility.
- Codex, Claude Code and Antigravity can request one continuation after a selection. A client may ignore it or stop on cancellation, error or quota exhaustion. No model is forced to create a task.
- The host has one database and one connection secret. Client names are self-reported. There is no offline replication, per-person revocation or public relay.

No runtime invariant companion is published. The host reads the same committed messages for every client and has no independent task replica to compare.

<a id="dev-note"></a>

### Dev Note

[Board tests](tests/browser.spec.ts), [discovery tests](tests/handoff.spec.ts), [protocol tests](tests/live.spec.ts), [profile tests](../../../apps/cli/tests/profiles/live/live.expected.e2e.ts) and the [session replay](../../../snapshots/session/live-task-directory/snapshot.yml) use local fixtures. Set `DSH_LIVE_TEST_PYTHON` to a Python 3 executable to exercise the fast templates in the profile tests. Run `python -m unittest discover -s tests -p test_hook.py` here to verify [field filtering and MCP forwarding](tests/test_hook.py).

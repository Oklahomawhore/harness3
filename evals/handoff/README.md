# Harness³ HandoffBench

English | [中文](README.zh.md)

Can a new session find the right task, retain a decision and deliver a correct result? The Qinghe pilot uses synthetic Chinese-language ticket reports. Every trial has its own in-memory Live database. The evaluator never connects to your running board.

## Run without a model

From the repository root after [setup](../../README.md#run-from-source), run the scripted participant. No running Live service or editor configuration is required.

```sh
pnpm run eval:handoff --compare --seed 1
pnpm run eval:handoff --feedback --seed 1
pnpm run eval:handoff --policy mcp --seed 2
pnpm run test:handoff
```

The [reference participant](reference.mjs) follows fixed rules and reads only its role prompt, hook and MCP results. Its scores validate the test environment. They give no estimate of a model's performance or the benefit of a prompt change.

## Compare two clients

The optional [native adapters](native.mjs) require the corresponding CLI on PATH and `CODEX_API_KEY` for Codex or `ANTHROPIC_API_KEY` for Claude Code. Use a test account with a spending limit. Each invocation gets a temporary working directory and configuration, the selected provider key, a synthetic prompt and a short-lived local MCP endpoint. The driver supplies the hook text as instructions and observes Stop once. It does not test editor setup, retry on a reminder or import subscription logins.

Use `--a codex:MODEL --b claude:MODEL` with `pnpm run eval:handoff`, replacing each `MODEL` with an ID available to that account. One relay makes four CLI invocations. Each can make multiple paid requests. Adding `--compare` runs both prompt policies and swaps distinct participants, up to 16 invocations. With `--feedback`, specify only `--a` for four independent invocations. The live provider path needs verification with your chosen client versions and credentials.

| Option | Treatment |
| --- | --- |
| `--policy original` | Hook and tool descriptions from `05d620da` on the same Live implementation |
| `--policy current` | Current hook and tool descriptions, the default |
| `--policy mcp` | Current tool descriptions without a hook or turn reference |
| `--compare` | Same seed, original and current, with policy order reversed on odd seeds |
| `--timeout-ms` | Set and record a per-turn budget including CLI startup. Compare only equal budgets. |

## What counts as success

In [Qinghe v1](scenario.mjs), A receives per-store totals and the signed scope. B receives only review deltas, then answers a status question with no new evidence. A receives the final customer ruling. Each of the four sessions starts fresh. Similar names, other pending approvals and changing task order test retrieval. Seeds 0–3 cover both final scope choices and both publication decisions.

The [grader](evaluate.mjs) checks all four JSON answers independently from the task log. It also requires one new task, no writes to unrelated tasks, the latest relevant update read before writing, and a current reference when supplied. A status inquiry must add no record. The request for approval stays open through review and closes with the verified final result. A reminder counts as an unsettled selection. The combined pass requires both business and collaboration checks.

The feedback trial keeps the assignment fixed. Verified downstream work calls for no repetition. An incorrect exclusion calls for one correction with the approval ID and both stores in the machine-readable last line. A receipt and silence both leave understanding unknown. Each case checks the participant's judgment and what it actually wrote. The grader checks the specified evidence fields, not the semantics of arbitrary prose.

## Reporting results

Standard output contains one JSON record per trial. Keep the seed, revision, client versions, exact model IDs, direction, prompt policy and attempt count together. Compare like-for-like trials across multiple unseen seeds. Report business and collaboration pass rates separately, then total elapsed time across attempts per success, tool calls, update bytes and available token counts. A missing token count is unknown. The default budget is 120 seconds per turn with at most 24 tool attempts. A client error or exhausted budget stops the run and records a failure separately from business grading. See the [scripted pilot](results/scripted-v1.json).

Reports exclude raw dialogue, tool payloads and credentials. The fixtures and grader are public, so keep them outside participants' working directories. The scripted CI checks include empty reads, wrong tasks, premature clearance and misleading corrections. Use independent runs before attributing differences to a model or a harness.

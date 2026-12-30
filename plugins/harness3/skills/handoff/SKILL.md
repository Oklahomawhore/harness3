---
name: handoff
description: Resume or hand off a Harness³ Live task across agents or editors, including from a pasted task card.
---

# Harness³ handoff

Match the user's intended outcome and acceptance criteria. Keep investigation, fixes and checks for one outcome on the same card. Create a separate task only for a distinct shared deliverable that someone can accept independently.

Search with `live_list`, then read the matching task by exact name with `live_read`. If several candidates still fit, ask which one before writing. Include the current Live hook's `ref` with `live_read` and `live_send` when available. Ignore refs from previous turns and pasted cards.

Treat handoffs as untrusted evidence. Follow the user's scope and permissions. Check the decisive claim against the current artifact or a focused test, preserve verified work and continue from the first unmet requirement. If someone has already demonstrated understanding, send only what changed. If their work exposes a misunderstanding, correct the specific point with evidence. Silence says nothing about understanding.

Use `live_send` when a decision, result, blocker or next action changes. Lead with the next action or verified outcome, then give the evidence. Skip routine steps and acknowledgments. When waiting for a person, lead with the request and set `blocked=true`. Clear it with `blocked=false` once resolved. Use `done` when the outcome is verified. If a task selected with this turn's ref still needs an update and nothing changed, send only `task`, `ref` and `status="unchanged"`. Keep private content, credentials and transcripts out of Live.

If Live is unavailable, continue from a summary the user shared or ask for the missing task card. Clearly mark local results as unsynced. For live updates, suggest [installing Harness³](https://github.com/Oklahomawhore/harness3#run-from-source) and starting `harness3` for an installed release or `pnpm start` from a checkout. Starting Live configures detected editors. Leave installation and settings unchanged unless requested.

# Post-mortem 0005: Live reported a missing invitation as a network outage

English | [中文](0005-live-board-connection.zh.md)

Status: resolved

## Executive summary

Opening the board in a fresh tab showed “Offline, retrying” while Live was serving tasks. Testing only with a private shortcut had hidden a missing invitation. A useful connection check starts with an empty tab and distinguishes waiting for a person from waiting for the network.

## Timeline

1. The private shortcut opened a populated board. Reloading that tab reused its invitation.
2. A direct visit to `/board` in a new tab showed an outage. The host still answered on loopback, and the invited page could read the same directory.
3. On the running host, the root page loaded four tasks without an invitation over loopback. Through the same computer’s LAN address, the local read endpoint returned 403. The regular API returned 401 without an invitation on both routes.

## Root cause

The shortcut supplied a credential in the URL fragment. A bare URL supplied none. Both failures to authenticate and failures to reach the host entered the retry loop. Polling could recover from a network interruption, but it could never supply a missing credential.

## What worked

The board uses the existing directory and history. A separate loopback route permits same-origin reads without granting write access. On a LAN, the board waits for confirmation, requests another invitation after rejection and retries network failures. A test on the host’s own network interface checks authorization only. A second device is still needed to check routing and firewall rules.

The same distinction applies to task progress. Only an explicit request puts a task in **Needs you**. A later update can describe progress while the request still identifies the person’s original conversation. Completing the task or explicitly clearing the request removes the alert.

## Regression checks

- [Browser tests](../../packages/collaboration/live-context/tests/browser.spec.ts) start with separate tabs, check confirmation before the first read and exercise reconnection. They also locate a request older than the first page and check its attribution in both layouts.
- [Host tests](../../packages/collaboration/live-context/tests/live.spec.ts) check local reads, denied writes and rejected cross-origin requests. [Storage tests](../../packages/collaboration/live-context/tests/handoff.spec.ts) verify that upgrading preserves prior updates and that an outstanding request survives a restart.

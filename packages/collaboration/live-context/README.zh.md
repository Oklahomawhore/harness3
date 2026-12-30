---
description: "用 live profile 在不同 AI 工具和设备间实现无感 handoff。"
kind: "package-bundle"
---

# Harness³ Live · 无感 handoff

[English](README.md) | 中文

## 概述

Live 让 AI 工具和手机共用任务目录。人或模型选择任务名并提交进度。钩子提供任务名，模型按需读取详情，普通对话留在原客户端。

## 目录

- [使用方法](#use-this-package)
- [实现方式](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用方法

### 启动 Live

[安装](../../../docs/public-release.zh.md)后运行 `harness3`。便携包用 `start.cmd` 或 `./start.sh`，源码仓库用 `pnpm start`。后台服务默认监听 `127.0.0.1:43127`，可以关闭终端。电脑重启后需再次启动 Live。

Live 通过用户配置目录和 PATH 查找 Codex、Antigravity、Claude Code、WorkBuddy 和 OpenCode，安装用户级钩子或插件和 MCP 设置。必要时重启工具。冲突或不可读的设置会跳过。完整版 DeepSeek Harness CLI 的新会话自动读取本机配置。

在 Codex 输入 `/hooks`，确认两条命令都指向 Live 安装目录。`UserPromptSubmit` 提供目录，`Stop` 检查已选任务的进度。信任状态由 Codex 保存，确认后启动和 `status` 仍会显示提示。

重复启动可扫描新工具。`harness3 status` 查看状态，`harness3 stop` 停止共享并撤回未经修改的 Live 条目。源码环境在 `pnpm start` 后加 `status` 或 `stop`。历史记录保留。

### 查看任务看板

在主机上打开 [Live 看板](http://127.0.0.1:43127/) 或同一地址下的 `/board`。使用自定义端口时以启动输出为准。**主机上的所有用户都能免配对读取全部共享任务。** 发布进度或邀请设备仍需要邀请凭据。

看板按「需介入」「进行中」「已完成」显示任务。点击卡片查看请求原文、来源和更早的进展。动态记录覆盖最近七天，隐藏标签页时暂停刷新。回复和授权请回到原应用。

选择**复制交接摘要**，即可复制任务名、状态、最新进展和仍待处理的请求。浏览器禁止访问剪贴板时，可以手动选取文字。请在分享前检查内容。复制不会改变任务状态，也不会授予 Live 访问权限。

### 连接其他设备

在可信局域网或加密 VPN 内，停止现有服务后运行 `harness3 start --host 0.0.0.0` 或 `pnpm start --host 0.0.0.0`。打开启动时列出的私有文件 `open.html`，选择「连接设备」和手机可达的地址。扫码核对地址，点「连接」。同一标签页刷新后仍保持连接。请保持主机唤醒。

若显示「待连接」，请粘贴对应地址的邀请。即使在主机上，使用局域网地址也需要邀请。邀请失效时重新扫码，网络中断时看板会自动重试。从看板底部的「任务历史」进入 `/history` 发布进度。在主机上也可直接用 `open.html` 打开历史页，或用 `board.html` 打开看板。

**持有邀请链接即可读写全部历史。** 两个入口文件均含邀请，请与邀请链接和二维码一起妥善保管。HTTP 明文传输。停止服务、移除 `invite.txt` 并重启后，全部旧链接失效。

### 接入编辑器

需要手动配置时，用 `harness3 serve` 在前台启动，再单独运行 `harness3 setup`。源码环境可用下方命令生成模板。命令会在 Live 数据目录下创建独立的模板目录。再次生成时，使用 `--out` 指定一个新目录。把对应条目合入客户端配置并在客户端启用。命令不会改写现有的编辑器设置。

```sh
pnpm dsh --profile live setup --source .
```

生成时加 `--name 小林` 可让其他人在任务进度上看到“小林 · Claude Code”。显示名不授予权限。

生成时可加 `--python <Python 3 可执行文件路径>` 以缩短启动时间。可选的 [Python 客户端](adapters/client.py)转发工具调用和钩子事件标识，省略提问与回答。

| 客户端 | 生成文件与行为 |
|---|---|
| Antigravity | 将 `antigravity/` 下的文件合入 `~/.gemini/config/` 同名文件。首次 `PreInvocation` 提供任务名，正常 `Stop` 可提醒补交一次进度。|
| Codex | 在可信项目的 `.codex/` 目录合入 `codex/config.toml` 和 `codex/hooks.json`。在 `/hooks` 或设置中的 Hooks 页面审核两个 [命令钩子](https://learn.chatgpt.com/docs/hooks)。首轮缺少工具时检查 [MCP 启动等待时间](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)，并在交互界面检查审批请求。 |
| Claude Code | 在项目根目录合入 `claude/.mcp.json` 和 `claude/.claude/settings.json` 的内容，启用 MCP 服务和[钩子](https://code.claude.com/docs/en/hooks)。 |
| OpenCode | 合入 `opencode/opencode.json`。插件提供任务名并提示缺少的更新，任务工具由 MCP 提供。|
| WorkBuddy | 支持[插件钩子](https://cloud.tencent.com/document/product/1831/137036)和 Bash 命令的版本可加载 `workbuddy/` 本地插件。只有 [MCP 连接器](https://www.workbuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Connector)的版本可导入 `workbuddy/.mcp.json`，此时仅支持主动读写。 |
| DeepSeek Harness | 启动 headless profile 时添加 `--patch <deepseek/live.patch.yml 的路径>`，挂载原生提问监听器与 MCP 工具。 |

支持 Streamable HTTP MCP 和私有 Bearer 凭据的手机工具可连接 `http://<电脑地址>:<端口>/mcp`。凭据只填写邀请链接中 `#` 后面的部分，接口地址里不放凭据。手机工具和内置网页都能查找任务、提交进度。

第二台电脑可从**连接设备**中复制所选地址的邀请链接，存入本机私有文本文件。在第二台电脑上运行生成命令，追加 `--connection <路径>` 指向该文件。请保留仓库和生成的 `source.env` 文件的原始路径。

只有 shell 的客户端可用 `pipe` 连接同一台电脑。标准输入和输出各为一条 JSON。以下命令可独立使用。

```sh
echo '{"op":"read"}' | pnpm dsh --profile live pipe --client Shell
echo '{"op":"send","text":"Keep the bell.","task":"opening"}' | pnpm dsh --profile live pipe --client Shell
```

### 继续工作

每个协作任务对应一个同事可独立验收的成果。用 `live_send` 新建任务前先用 `live_list` 搜索。目标相同就沿用原任务名。闲聊和私密工作留在本地。

接手或交接前，先用 `live_read` 读取最新进展，对照实际工作核实。决策、结果、阻塞或下一步有变化时，用 `live_send` 记录。常规操作、重试和收悉回执无需单独记录。开头写明下一步、需要人处理的请求或最终结果，再附上关键决策和同事能复核的证据。

根据同事在同一任务上的实际进展调整下一条记录。同事已用你的成果通过下一项检查时，只写新增变化。同事追问背景或遗漏约束时，补充缺失的细节和验证方法。仅凭沉默或收悉回执无法判断交接是否成功。

钩子列出任务名、未展示的数量和临时 `ref`。模型用 `live_read` 和本轮 `ref` 选中任务。省略 `ref` 时只读取进度，不影响任何窗口的进度检查，即使多个窗口使用相同的客户端名称。如果引用已过期，或客户端名称与签发引用时不一致，Live 会拒绝请求。

本轮有 `ref` 时，用 `live_send` 提交同一个 `ref`。已选任务还在等待更新但没有变化时，只提交 `task`、`ref` 和 `status: unchanged`，不会新增记录。未选中任务且没有变化时无需调用。用 `done` 和已验证的结果完成任务，再次更新即可恢复。

需要人处理时，Agent 用 `blocked: true` 上报，在 `text` 开头写明请求。只有确知原应用中的对话名并且可以共享时，才填写 `conversationTitle`。所有连接者都能看到该标题，未知或敏感时请省略。页面显示上报客户端和时间，回复和授权请回到原应用完成。

`live_list` 和指定任务的 `live_read` 显示当前 `blocked` 标记和原始 `blocker` 摘要。其他客户端提交普通进度时该提醒仍保留。设置 `blocked: false` 或提交 `done` 可解除提醒，重新打开任务不会恢复旧提醒。`unchanged` 不能携带正文、标记或标题。

手机手动更新无需模型密钥。要启用 AI 整理发布，在电脑设置 `DSH_LIVE_API_KEY`，启动时加 `--model default`。模型接收任务名、该任务最近一次更新和草稿。只有完整结果会发布，模型服务可能收费。

-----

<a id="understand-the-implementation"></a>
## 实现方式

<details>
<summary>内部实现</summary>

[配置层](cordis.patch.yml)启动一个主机。[SQLite](src/history.ts) 用 `tasks.sqlite` 持久化显式提交的进度。打开第 4 版任务库时，主机在一个事务内升级到第 5 版。已有记录没有对话名和提醒。任务选择和停止钩子的补交提醒仅保存在内存中，已上报的阻塞在重启后保留。主机不读取或修改原来的会话数据库。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

参阅[协作包](../README.zh.md)与[启动器](../../boot/app-boot/README.zh.md)。

-----

<a id="model-experience"></a>
## 模型体验

### 共享上下文

#### 模型看到什么

`live_list` 可检索所有任务，包括已完成和不活跃的任务。每页最多 50 条预览，传入最后一条 `seq` 作为 `before` 继续翻页。`live_read` 获取指定任务进度。`live_send` 保存更新或确认无变化。

#### Token 影响

钩子最多提供 `taskLimit` 个名称（默认 12），优先展示本窗口最近选中的任务。已完成或 `idleDays` 天（默认 30）没有更新的任务退出自动列表，仍可查询。钩子长度只受名称影响，与对话长度无关。

#### KV Cache 影响

工具定义保持稳定。每轮的临时标识会改变目录末尾。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- 创建任务需要主动写入。名称去除首尾空白并做 NFC 规范化后精确比较。目录排序不指定负责人。
- Codex、Claude Code 和 Antigravity 在选中任务后可请求继续一次。客户端可能忽略提醒，取消、出错或额度耗尽时也可能直接停止。创建任务由模型或人决定。
- 主机使用一个数据库和一个连接密钥，显示名由客户端提供。不支持离线复制、单独撤销某个成员或公网中转。

本包不发布运行时不变量插件。所有客户端从相同的已提交消息读取数据，主机没有可供独立比对的任务副本。

<a id="dev-note"></a>

### 开发备注

[看板测试](tests/browser.spec.ts)、[发现测试](tests/handoff.spec.ts)、[协议测试](tests/live.spec.ts)、[客户端进程测试](../../../apps/cli/tests/profiles/live/live.expected.e2e.ts)和[会话回放](../../../snapshots/session/live-task-directory/snapshot.yml)使用本地测试数据。将 `DSH_LIVE_TEST_PYTHON` 设为 Python 3 可执行文件路径，可以在进程测试中验证快速模板。可在本目录运行 `python -m unittest discover -s tests -p test_hook.py` 检查[字段过滤与 MCP 转发](tests/test_hook.py)。

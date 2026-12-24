# Antigravity 会话查看器

[English](README.md) | 中文

纯前端（H5）的 Antigravity 本地会话记录查看器，不需要服务器，数据不离开浏览器。

## 使用

### 方式一：本地一键启动（推荐，不受新版浏览器目录限制）

Chrome / Edge 159+ 启用了 `FileSystemAccessBlockHomeDotFiles` 安全策略，会拦截 `showDirectoryPicker` 访问用户主目录下以 `.` 开头的目录（如 `C:\Users\<用户名>\.gemini` 及其子目录），并提示「由于此文件夹包含系统文件，无法将其打开」。

1. Windows 直接双击 [start.bat](start.bat)（或终端运行 `node server.js`，也可传入自定义目录如 `node server.js "C:\Users\<用户名>\.gemini\antigravity-cli"`）。
2. 自动在浏览器打开 `http://127.0.0.1:<端口>/` 并加载本机 `.gemini` 下的 IDE 和 AGY CLI 会话（仅监听本机回环地址，纯只读，数据不离开本机）。

### 方式二：纯前端直接打开 `index.html`

1. 用 Chrome / Edge 直接双击打开 `index.html`（`file://` 即可）。
2. 点击「选择目录」或「兼容模式选目录」（当浏览器提示「包含系统文件」时，用「兼容模式选目录」可走传统文件夹选择），选择 `C:\Users\<用户名>\.gemini`（可同时自动加载 IDE 和 AGY CLI 会话；也可单独选择其下的 `antigravity` 或 `antigravity-cli`）。
3. 左侧按工程工作区目录列出会话（不论是 Antigravity 还是 AGY CLI，每个工程独立成一个目录并自动消歧，不再合并到同一个 default 目录）；会话上会标识 `[CLI]` 或 `[IDE]` 来源；点击会话查看完整记录与关联子代理。搜索框旁的「全部折叠 / 全部展开」按钮可一键折叠或展开所有工程。

Chrome / Edge 会记住目录，下次点「打开上次目录」即可；其他浏览器会退回到文件夹上传方式。

> 界面会根据系统 / 浏览器语言自动适配中文或英文，侧边栏顶部也提供中英手动切换按钮。

## 数据结构

| 位置 | 内容 |
| --- | --- |
| `conversation_summaries.db` → `conversation_summaries` | 每个会话一行：`conversation_id`(UUID)、`title`、`project_id`、`workspace_uris`、`parent_conversation_id`(子代理) 等 |
| `conversations/<UUID>.db` → `steps` | 会话的每一步，`step_payload` 是无 schema 的 protobuf |
| `conversations/<UUID>.db-wal` | 尚未写回的数据，加载时自动合并 |
| `conversations/<UUID>.pb` | 旧版格式，内容已加密，无法解码 |

`step_payload` 中已识别的字段（字段号）：

- `1` 步骤类型，`4` 状态，`5` 元数据（`5.1` 时间戳，`5.4` 工具调用 `{1 id, 2 名称, 3 参数 JSON}`）
- 类型 14 用户输入：`19.2` 文本
- 类型 15 助手回复：`20.1`/`20.8` 正文，`20.3` 思考过程，`20.7` 工具调用
- 类型 21 运行命令：`28.23` 命令，`28.2` 工作目录，`28.21.1` 输出
- 类型 132 通用工具结果：`140.2.1` 输出
- 类型 127 调用子代理：`143.9` 任务，`143.10.1` 子会话 UUID
- 其他类型按通用方式展示；每一步都可展开「原始数据」查看完整解码树

## 文件

- `index.html`、`css/style.css`
- `js/app.js` 界面与数据读取，`js/proto.js` protobuf 解码，`js/wal.js` WAL 合并
- `lib/` sql.js 1.10.3（wasm 以 base64 内嵌，保证 `file://` 下可用）、marked 12.0.2

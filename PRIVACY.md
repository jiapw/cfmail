# Data flows and privacy / 数据流与隐私

What data CFMail handles, where it lives, and under what circumstances anything leaves your own Cloudflare account.

本文件说明 CFMail 处理哪些数据、存在哪里、什么情况下会有数据离开你自己的 Cloudflare 账号。

Written for **the operator** — you run this code in your own Cloudflare account, so you are the controller of this data.

面向的是**部署方** —— 你把这套代码跑在自己的 CF 账号里,你就是这些数据的控制者。

---

## 1. The three things that matter most / 先说最重要的三句

1. **No telemetry, no phone-home, no license server.** Not a single line of it — grep the source to verify. The author receives nothing and can see nothing about your deployment.
   **没有遥测,没有回家调用,没有 License 校验服务器。** 代码里一处都没有,可以全文搜索验证。作者不接收任何数据,也拿不到你的任何信息。
2. **All mail data stays in your own Cloudflare account** — bodies and attachments in your R2, metadata and indexes in your D1.
   **所有邮件数据只存在你自己的 Cloudflare 账号里**:正文和附件在你的 R2,元数据和索引在你的 D1。
3. **On default settings the only outbound connection is mail delivery itself.** Everything else is optional and off by default.
   **默认配置下,唯一的对外连接是收发邮件本身**。其余全部是可选项,且默认关闭。

---

## 2. Where data lives / 数据存在哪里

All inside the operator's own Cloudflare account:
全部在部署方自己的 Cloudflare 账号内:

| Data / 数据 | Location / 位置 | Notes / 说明 |
|---|---|---|
| Raw messages (full MIME, attachments, inline images) / 邮件原文 | **R2** | One object per message / 一封一个对象 |
| Message metadata, body text, full-text index / 元数据、正文文本、全文索引 | **D1** | `messages` / `message_texts` / `messages_fts` |
| Users, sessions, mailboxes, grants, invites / 用户、会话、邮箱、授权、邀请 | **D1** | Passwords are PBKDF2-SHA256 hashes at 100,000 iterations, not reversible / 密码为不可逆哈希 |
| Contacts / 通讯录 | **D1** | Collected automatically from correspondence / 从往来邮件自动采集 |
| Mail to non-existent addresses / 发给不存在地址的来信 | **D1** `unrouted` | Purged automatically on a schedule / 定期自动清理 |
| Drafts, in-flight uploads / 草稿、上传中的附件 | **D1** + **R2** | |
| AI conversations and long-term memory / AI 对话记录与长期记忆 | **Durable Object** + D1 | Only when the assistant is enabled / 仅启用 AI 时 |
| Tracked share visits and events / 分享访问记录与事件 | **D1** `drive_share_visits` / `drive_share_events` | Opt-in per share; 90-day retention; owner can clear / 按分享开启，保留 90 天，所有者可清空 |
| Font cache / 字体文件缓存 | **R2** | See "Fonts" below / 见下方"字体" |

Other personal data that gets stored:
其它会落库的个人数据:

- **`sessions.ua`** — the User-Agent of a signed-in device, kept 30 days (the session lifetime), so users can recognise their own devices.
  登录设备的 User-Agent,保留 30 天(会话有效期),用于让用户辨认自己的登录设备。
- **Failed-login counters and lockout timestamps** on `users`, used for rate limiting.
  登录失败计数与锁定时间,存在 `users` 上,用于限速。
- **IP addresses are recorded only for form submissions and shares explicitly configured to record visits.** Other rate limits use hashes. Cloudflare's own platform logs are separate.
  **只有表单提交、以及明确开启访问记录的分享会记录 IP。**其他限速使用哈希；Cloudflare 自己的平台日志另算。
- **Share history is optional and off by default.** For internal shares, identity comes from the signed-in account; for public shares it comes from the email address the visitor verified. Visitors see a recording notice. The owner can see that identity, entry time, visible-page duration, file/page/download/playback events, device/browser/OS, IP and Cloudflare's approximate country/region/city. No camera, microphone or screen content is captured. Records stay in the operator's D1, are available only to the share owner, expire after 90 days (hourly cleanup), and can be cleared earlier. Deleting a share also deletes its visits and events. This setting does not turn on site-wide analytics.
  **分享访问记录可选，默认关闭。**内部分享使用登录身份，公开分享使用访问者验证过的邮箱，访问者会看到记录提示。所有者可以看到该身份、进入时间、页面可见时长、文件/页面/下载/播放事件、设备/浏览器/系统、IP 与 Cloudflare 估算的国家/地区/城市。不采集摄像头、麦克风或屏幕内容。记录只存于部署方自己的 D1，仅分享所有者可查看，90 天后按小时清理，也可提前手动清空；删除分享会一并删除到访和事件。这项设置不会开启全站访问统计。
- **Form submissions include IP and location in answer mail, and in saved answers when enabled.** When somebody fills in a form, the answer mail delivered to the recipients the designer chose carries the submitter's IP address and the country/region/city Cloudflare resolved it to, alongside their local time and time zone — the designer asked for exactly that, and the person filling the form is told nothing less than the recipients are. The public form endpoints rate-limit by a salted hash of the IP (`form_throttle`), swept after two hours. Verification codes for public forms go out as ordinary system mail. Automatic translation of a form's texts sends the **designer's** texts (never the answers) to Workers AI whenever the designer ticks a second language; the model and the prompt are set by a global administrator under Admin → Models, independently of the assistant's per-domain switch. A designer may also choose, per form, to **keep the answers in CFMail** (D1 for the answers, R2 for uploaded files, IP and location included); kept answers can be opened by the designer and by anyone holding a recipient mailbox, and stay until the designer deletes them or the form.
  **表单答复邮件包含 IP 与位置，若启用保存答复，也会写入数据库。** 有人填写表单时,送达设计者指定收件箱的那封答复邮件会带上填写者的 IP 和 Cloudflare 解析出的国家/地区/城市,连同其本地时间与时区 —— 这正是设计者要求的。公开表单端点按 IP 的加盐哈希限速(`form_throttle`),两小时后清扫。公开表单的验证码走普通系统邮件。表单文本的自动翻译只把**设计者**的文本(绝不含答复)送到 Workers AI,只要设计者勾选了第二种语言就会发生;用哪个模型、什么提示词由全局管理员在 后台 → 大模型 里设定,与 AI 助手的按域开关无关。设计者还可以按表单选择**把答复保存在 CFMail 里**(答复进 D1、上传的文件进 R2,含 IP 与位置);保存的答复由设计者和持有接收邮箱的人查看,一直保留到设计者删除它或删除表单。

---

## 3. When data leaves your account / 什么情况下数据会离开你的账号

### Always on — inherent to being an email system / 默认就有的

| Destination / 目的地 | What is sent / 送出什么 | Trigger / 触发条件 | Can it be turned off? / 能否关闭 |
|---|---|---|---|
| The recipient's mail server / 收件人的邮件服务器 | Mail you send / 你发出去的邮件 | A user sends mail / 用户发信 | That *is* the email system / 这就是邮件系统本身 |
| Cloudflare Email Routing / Email Sending | Mail in and out / 收发的邮件 | Always / 一直 | No — it is the platform / 否,是平台本身 |

### Optional — off by default / 默认关闭或可选的

| Destination / 目的地 | What is sent / 送出什么 | Trigger / 触发条件 | How to disable / 怎么关 |
|---|---|---|---|
| **Brave Search / DuckDuckGo** | **Search queries the model writes from conversation content** / 模型根据对话内容生成的**搜索词** | AI enabled **and** "internet access" enabled / AI 已开 **且** 联网能力已开 | **Off by default.** Admin → AI assistant → Internet access / **默认就是关的** |
| **Any website** (`open_url`) / 任意网站 | Target URL + your Worker's egress IP / 目标 URL + Worker 出口 IP | Same as above / 同上 | Same switch / 同一个开关 |
| **Cloudflare Workers AI** | Conversation content, and the mail a user asks the assistant to read / 对话内容,以及用户让 AI 读的邮件 | AI enabled / AI 已开 | Turn the assistant off per domain / 按域名关掉 AI |
| **Cloudflare Realtime (SFU and TURN)** | The audio and video of a meeting, while it is in progress / 会议进行中的音视频 | Meetings enabled **and** somebody is in one / 会议已开 **且** 有人正在开会 | Turn meetings off per domain / 按域名关掉会议 |
| **challenges.cloudflare.com** | Turnstile token + **the end user's IP** (`remoteip`) / Turnstile token + **终端用户 IP** | Turnstile configured / 配了 Turnstile | Delete `TURNSTILE_SITEKEY` from `wrangler.jsonc` and redeploy / 删掉该项重新部署 |
| **Amazon SES / Resend** | Full outbound messages / 你发出去的邮件全文 | Either chosen as the sending channel / 选了这两个发信通道 | Use `MAIL_PROVIDER=cf` / 改用 CF 通道 |
| **fonts.googleapis.com / fonts.gstatic.com** | A font name — **no user information** / 字体名,**不含**任何用户信息 | A user picks a non-system font / 用户选了非系统字体 | See below / 见下 |

### Meetings / 关于会议

- **An end-to-end encrypted meeting** is encrypted in each participant's browser before anything leaves it, with a secret the server never receives: it is made in the organiser's browser, carried in the meeting's link after the `#` (which browsers do not send to servers), stored only on the devices that opened that link, and passed on by the organiser themselves. The server stores only that the meeting is encrypted. Neither the server nor Cloudflare can read such a meeting, and it cannot be transcribed or broadcast. Anybody who has ever held the full link can decrypt it, so the link is to be shared like a key.
  **端到端加密的会议**在离开每位与会者的浏览器之前就已加密,所用的秘密服务端从不接收:它在组织者的浏览器里生成,放在会议链接的 `#` 之后(浏览器不会把这一段发给服务器),只保存在打开过这条链接的设备上,由组织者自己转交。服务端只记得"这场会议是加密的"。服务端与 Cloudflare 都读不了这样的会议,它也不能被转写或直播。凡是拿到过完整链接的人都能解密,所以这条链接应当像钥匙一样分享。
- A meeting's audio and video travel **from each browser to Cloudflare's Realtime SFU and on to the other browsers**, inside your own Cloudflare account's Realtime app. They do not pass through the Worker, and the SFU forwards packets without decoding them; nothing of a call is recorded unless somebody in it presses record.
  会议的音视频**从每个浏览器到 Cloudflare 的 Realtime SFU,再到其他浏览器**,走的是你自己账号下的 Realtime app。它们不经过 Worker,SFU 只转发包、不解码;除非会中有人按下录制,通话内容不会被保存。
- **What is stored about a meeting is what was agreed when it was made** — its title, its settings, who was invited — and, each time it is held, when it started, when it ended and how many people it reached at its largest. **Not who came**: the list of who is in a room lives in the room and is gone when the last person leaves. Chat is never stored anywhere.
  **落库的只有会议创建时约定的东西** —— 标题、设置、邀请了谁 —— 以及每开一次:何时开始、何时结束、最多到过多少人。**不记谁来了**:房间里有谁,只存在于房间里,最后一个人离开就没了。聊天内容不存于任何地方。
- **Recording is off unless the organiser allowed it when making the meeting, and a host then starts it.** A small meeting is recorded by the host's own browser, and the file goes into **that host's own Drive** like any other file they upload — the server never holds the media. While a recording runs, everybody in the meeting sees a "Recording" mark, and it goes out the moment the recording host stops or leaves.
  **录制默认关闭:须由组织者在创建会议时允许,再由主持人在会中开启。**小组会议由主持人自己的浏览器录制,文件像他上传的任何其他文件一样进入**这位主持人自己的网盘** —— 服务端从不持有媒体。录制期间所有与会者都能看到「正在录制」标记;录制的主持人一停止或一离开,标记立即熄灭。
- **Transcripts and minutes are a second, separate choice** the host makes when starting a recording. If chosen, the meeting's mixed sound is cut into pieces of a few minutes, and each is sent through the Worker to the **speech model on Workers AI in the same Cloudflare account**; each piece is held for that one request and written nowhere. The words come back to the host's browser, are summed up once by the domain's chat model when the recording stops, and are saved as a Markdown file in the host's Drive. The server keeps no transcript. The minutes are mailed to the invitees **only if the host, having read them, presses send**. An end-to-end encrypted meeting cannot be transcribed at all.
  **文字稿与纪要是主持人开始录制时的另一个、单独的选择。**选了的话,会议的混音会被切成几分钟一段,经 Worker 逐段送到**同一个 Cloudflare 账号下 Workers AI 的语音模型**;每一段只在那一次请求期间被持有,不写到任何地方。文字回到主持人的浏览器,录制停止时由该域名的对话模型一次性写成摘要,以 Markdown 文件存进主持人的网盘。服务端不保存文字稿。纪要**只有在主持人读过并按下发送之后**才会寄给受邀人。端到端加密的会议完全不能被转写。
- **A broadcast meeting leaves your account's Realtime app for one more place: Cloudflare Stream, in the same account.** A container (also in your account) subscribes to what the room is showing, composites one picture, and pushes it to a Stream live input made for that sitting; the audience plays it from Stream. Stream records every broadcast it serves; when it is over the recording is kept or deleted as the organiser chose when making the meeting. People watching are not in the room and are not counted or listed anywhere by CFMail; whether Stream's own analytics count them is governed by Cloudflare's terms.
  **直播会议会让内容从你账号的 Realtime app 再去一个地方:同一账号下的 Cloudflare Stream。**一个容器(同样在你的账号里)订阅房间正在展示的内容,合成一路画面,推到为这一场新建的 Stream live input;旁观者从 Stream 播放。Stream 会为它提供观看的每一场直播录像;结束后录像按组织者创建会议时的选择保留或删除。旁观者不在房间里,CFMail 不在任何地方对他们计数或列名;Stream 自身的统计是否计入他们,以 Cloudflare 的条款为准。
- **What the audience says is kept only while the meeting lasts.** The last fifty lines of a broadcast's audience chat (name, text, time, and — to let a host silence somebody — the viewer's random id or account id), the list of people asking to speak, and the list of people silenced live in a Durable Object of the meeting's own, never in the database, and are deleted when the meeting ends, or after six hours in which nobody is connected. The head count on screen is the number of open pages, not a list of anyone. A viewer who is not signed in is known by a random id their browser made and the name they typed: their browser keeps both (with the signed card the name comes back as), and the meeting's object keeps them beside what they said, for as long as it keeps that. A signed-in viewer is shown by their display name, or the part of their address before the @, never the whole address. No address is recorded; the rate limits are keyed by a hash, as everywhere else.
  **观众说的话只在会议期间留着。**一场直播观众聊天的最近五十句(名字、内容、时间,以及 —— 为了让主持人能禁言某人 —— 观众的随机 id 或账号 id)、申请发言的名单、被禁言的名单,存放在这场会议自己的 Durable Object 里,从不进数据库;会议结束即删除,或在六个小时没有任何连接后删除。屏幕上的在看人数是打开着的页面数,而不是任何人的名单。未登录的观众只以浏览器生成的随机 id 和他自己输入的名字被识别:他的浏览器留着这两样(连同名字换回来的签名卡),会议自己的对象把它们记在他说的话旁边,那些话留多久,它们就留多久。已登录的观众显示为他的显示名,或地址 @ 前面那段,从不显示完整地址。不记录 IP;限速按哈希计,与其他地方一样。
- Guests (people with no account) are identified by the name they type and nothing else. Their IP address is used for rate limiting as a one-way hash and is never written down — the same as everywhere else in CFMail.
  访客(没有账号的人)只以他们自己填写的名字来识别。其 IP 仅以单向哈希的形式用于限速,从不落库 —— 与 CFMail 其余各处一致。
- Unlike a peer-to-peer WebRTC call, the people in a meeting do **not** learn each other's IP addresses: every browser talks only to Cloudflare.
  与任何点对点的 WebRTC 通话不同,与会者**不会**互相得知对方的 IP:每个浏览器只与 Cloudflare 通信。

### Fonts / 关于字体

Fonts are fetched **server-side by the Worker** and cached in your own R2. **The browser never contacts Google**, so end users' IP addresses, Referer and cookies never reach them — Google only ever sees your Worker's egress IP.

字体由 **Worker 服务端代理**获取,文件缓存进你自己的 R2。**浏览器从不直连 Google**,因此终端用户的 IP、Referer、Cookie 都不会到达 Google;Google 只会看到你的 Worker 的出口 IP。

This is deliberate: in 2022 a German court (LG München) held that embedding Google Fonts directly in the frontend leaked visitor IPs in breach of the GDPR. The proxy design sidesteps that problem.

这一点是有意设计的:2022 年德国慕尼黑地方法院曾判决网站前端直接引用 Google Fonts 泄露访客 IP 违反 GDPR。本项目的代理式实现规避了这个问题。

### The AI assistant / 关于 AI

- Cloudflare states it [does not use customer content to train the models on Workers AI](https://developers.cloudflare.com/workers-ai/platform/data-usage/), and acts as a processor under its [Customer DPA](https://www.cloudflare.com/cloudflare-customer-dpa/).
  Cloudflare 声明不使用客户内容训练模型,并在其 DPA 中作为数据处理者。
- The assistant can only read **mailboxes the signed-in user already has permission for**. An administrator cannot use it to read someone else's mail — this is a deliberate design line, because in many jurisdictions viewing another person's communications on their behalf constitutes interception.
  AI 只能读**当前登录用户自己有权限的**邮箱。管理员无法通过 AI 读别人的邮件 —— 这是有意的设计红线,在很多法域,代他人查看通信内容构成通信拦截。
- **Internet search is off by default.** It is the only feature that sends mail-derived content to a third party; confirm your own compliance position before enabling it.
  **联网搜索默认关闭**。这是唯一会把邮件衍生内容发给第三方的功能,开启前请确认你的合规立场。

---

## 4. Deletion and export / 删除与导出

| Capability / 能力 | Where / 位置 |
|---|---|
| Export selected mailboxes as `.eml` to a local folder / 导出邮箱为 `.eml` 到本地目录 | Admin → Import/Export tools / 后台 → 导入导出工具 |
| Erase everything in a mailbox (messages, attachments, R2 objects, indexes, contacts) / 清空某邮箱的全部内容 | Admin → Mailboxes → Erase contents / 后台 → 邮箱 → 清空内容 |
| Delete a mailbox and its user account / 注销整个邮箱及其用户 | Admin → Mailboxes → Delete / 后台 → 邮箱 → 注销 |
| Users deleting their own mail / 用户自行删除邮件 | Mail UI; permanent deletion after Trash / 邮箱界面,进回收站后可永久删除 |

**This project does not auto-expire mail.** Messages are kept until someone explicitly deletes them. If your jurisdiction requires storage limitation (e.g. GDPR Art. 5(1)(e)), you must define and apply a retention policy yourself.

**本项目不做自动保留期清理。** 邮件会一直保留,直到有人显式删除。如果你所在的法域要求存储限制,需要你自己制定并执行保留政策。

`unrouted` (mail sent to addresses that don't exist) is the exception — it is purged on a schedule. Those senders never intentionally contacted you, so it should not be kept indefinitely.

`unrouted` 是例外,会定期自动清理 —— 这些人并没有主动联系你,不该长期留存。

---

## 5. Audit / 审计

Sensitive administrator actions — creating and deleting mailboxes, erasing contents, exporting, revoking sessions, changing permissions, viewing unrouted mail — are recorded in the `audit_log` table and can be viewed and downloaded from the admin console.

管理员的敏感操作(建/删邮箱、清空内容、导出、撤销登录、改权限、查看未匹配来信等)记录在 `audit_log` 表,后台可查看和下载。

---

## 6. Who is responsible for what / 责任划分

```
You (the operator)  = Data Controller / 数据控制者
Cloudflare          = Data Processor (see the Cloudflare Customer DPA) / 数据处理者
The author          = neither — never touches any data / 不接触任何数据,既非控制者也非处理者
```

This project is **software, not a service**. The author never receives, stores or accesses any of your data, so **there is no DPA to sign with the author**.

本项目是**软件**,不是服务。作者从不接收、存储或访问你的任何数据,因此**无需与作者签署 DPA**。

Your relationship with Cloudflare is governed by the [Cloudflare Customer DPA](https://www.cloudflare.com/cloudflare-customer-dpa/). Cloudflare provides ISO/IEC 27001 and SOC 2 Type II audit reports and participates in the Data Privacy Framework.

你与 Cloudflare 之间的关系由 Cloudflare Customer DPA 约束,CF 提供 ISO/IEC 27001、SOC 2 Type II 等审计报告,并参与 Data Privacy Framework。

If you need data kept in a particular region, set the location when creating D1 and R2 (D1 supports a location hint, R2 supports jurisdictional restrictions such as the EU). That is configured in your own Cloudflare account and is unrelated to this project's code.

如果你需要把数据限制在特定地区,请在创建 D1 和 R2 时设置位置(D1 支持 location hint,R2 支持 EU 等司法辖区限制),这是在你的 Cloudflare 账号里配置的,与本项目代码无关。

---

*This document describes how the software behaves. It is not legal advice — consult your own counsel about your specific obligations.*

*本文件描述软件行为,不构成法律意见。具体合规义务请咨询你自己的法律顾问。*

# CFMail — 基于 Cloudflare 的企业 Webmail

[English](README.md) · **简体中文**

[快速开始](#快速开始) · [API Token 权限](#api-token-权限) · [备份](#备份) · [架构](#架构)

在**你自己的 Cloudflare 账号**中部署企业邮箱、表单、网盘和会议。收信、存储和网页客户端都运行在你的账号内。

本项目采用 [MIT 许可](LICENSE)。数据流与隐私说明见 [PRIVACY.md](PRIVACY.md)。

> **没有遥测、后台回传或许可证验证服务器。** 可在源码中自行核对。

---

## 功能

登录一次，即可通过同一个导航栏访问**邮件**、**表单**、**网盘**和**会议**。

### 邮件

快速回复和完整回复优先使用来信的 `Reply-To`，未设置时使用 `From`。对已发邮件的回复仍发给原收件人。可运行 `node --test scripts/test-reply-target.mjs` 验证。

- **多域名** — 一次部署服务任意多个公司域名，每个域名有独立的品牌和主题。
- **Gmail 风格客户端** — 会话聚合、全文搜索、文件夹、星标、shift 连选、批量操作、拖拽附件，富文本编辑器支持内嵌图片和多窗口最小化。
- **共享邮箱** — 一个邮箱可授权给多人（所有者 / 成员 / 只读）。
- **邀请制注册** — 单人一次性链接用于招一个人。共享链接发给一整队人，在过期前不限注册人数。两种都要验证邮箱。
- **别名与 catch-all** — 可把额外地址映射到真实邮箱，未匹配的来信也能查看。

### 网盘

- **按域名开启，默认关闭** — 域管理员开启并设定默认配额，可单独调高或调低某个用户。
- **Google Drive 风格客户端** — 网格与列表视图、路径面包屑、拖拽移动（单个或整组，带叠层拖影）、框选、shift 连选与 ctrl 加选、包括空白处在内的右键菜单，以及已加星标 / 最近使用 / 共享给我 / 回收站。
- **整个文件夹拖进来** — 目录树会被递归还原。大文件走分片直传 R2（90 MB 以内单次，超过按 32 MB 分片）。
- **不下载即预览** — 纯文本与代码、Markdown、**docx** 排版成白纸、**pptx** 逐页绘制、**xlsx/xlsm/csv/tsv** 带工作表标签、PDF、图片、视频、SVG、drawio、MHTML，以及进全沙箱框架的 HTML。
- **压缩包当文件夹** — 点进 `.zip` / `.7z` 直接浏览、预览里面的文件、甚至直接播放里面的视频。加密压缩包（7z AES-256、传统 ZipCrypto）输入密码即可打开，密码绝不离开浏览器。
- **分享** — 按所选内容生成链接：**内部**（需登录，可限定单一域名，只读或可编辑）或**公开**（无需账号，恒为只读）。可设过期、备注、随时撤销。内部链接还会列出哪些同事已加入，可逐个移除。
- **全类型缩略图** — 图片、视频抽帧、PDF 首页、文本文件都有缩略图，上传时在浏览器里生成。

### 分享访问记录

在「网盘 → 分享与互动」可为内部分享或要求邮箱验证的公开分享开启记录。所有者可浏览到访，以及打开的文件、页码、播放和下载；访问者会看到记录提示。停留时长只计页面可见时间，间隔超过 30 分钟另算一次访问；同一身份短时间刷新会续用。重试不会重复计数。记录支持分页、保留 90 天，可按分享手动清空，删除分享时也一并清除。

运行 `node --test scripts/test-share-tracking.mjs` 可测试访问记录的生命周期、访客身份、重试、分页和清理。

### 表单

- **问卷与反馈表，答复以邮件送达** — 设计一份表单、发出一条永久链接，每份答复都以填写者的名义作为一封邮件送达你指定的收件箱：本地时间与时区、表单版本、IP 及 Cloudflare 解析出的国家和城市，以及每道题与答案。是否额外保存答复由每份表单的设置决定。
- **十四种题型** — 单行/多行文本、是/否、单选/多选（每个选项可带解释）、整数/小数、日期、国家、地址、单个/多个文件、单张/多张图片。每道题都可以带一个点 **?** 展开的解释。
- **公开或内部** — 公开表单填姓名和邮箱，可选在提交时用验证码证明地址。内部表单仅限登录成员，地址自动填入。
- **主题模板** — 主题可引用 `{sender}`、`{email}`、`{form}`、`{version}` 和任何短答题的标识，收件箱自然就分好了类。
- **答复保存方式** — 按表单选择：只发邮件（不保存）、保存在 CFMail 且邮件只带链接、或保存并把完整内容发邮件。保存的答复（含文件）由设计者和持有接收邮箱的人从表单列表打开，一直保留到删除。
- **自动多语言** — 勾选要提供的语言，由 Workers AI 模型翻译你的文本（用哪个模型、什么提示词在 后台 → 大模型 里统一设定）。填写页按访问者浏览器语言打开、可切换。链接可带参数预填（`#/f/<token>?name=…&q1=…`）。
- **版本、停用、永久链接** — 每次保存改动都递增版本号，答复邮件写明对应版本。停用后同一链接显示停用提示。只有删除才会让链接失效。填写页使用设计者选定的配色、明暗模式、字体和字号，访问者可以切换语言。新表单沿用上一份表单的外观设置。

### 会议

每个域名都默认关闭，由管理员在后台 → 会议 里按域名打开。直播会议在那里另有一个开关。部署还没拿到会议所需的东西（Realtime app，见下文权限）时，界面上根本不出现「会议」入口。

- **语音、可选视频、同一时刻一块屏幕** — 最多 32 人的会议（上限按域名设定），跑在 Cloudflare 的 Realtime SFU 上。媒体只在浏览器与 Cloudflare 之间流动。Worker 只做信令，也不记录谁参加了哪一场。
- **人人等大，尽量大** — 没有「主讲人」，也没有什么需要申请：每个人的摄像头都是同一种画面，排成窗口放得下的最大等大格子（宽屏上两人左右并排，手机上上下叠放）。创建会议时选定的画幅（480p / 720p / 1080p）是两人对谈时摄像头的发送清晰度。同屏人数多了会自动降档，流量不会随人数平方增长。同一时刻可以有一个人共享屏幕，屏幕占大区，其余人排在旁边。会议也可以设成纯音频。
- **端到端加密** — 小组会议的一个开关。组织者的浏览器生成一个秘密，放在会议链接 `#` 之后 —— 地址里浏览器从不发给服务器的那一段。它只保存在打开过这条链接的设备上，完整链接由组织者自己用信任的方式转交。声音和画面在每个浏览器里逐帧加密（AES-256-GCM，每个发送者一把由秘密派生的钥匙），Cloudflare 和这台服务器都读不到。邀请邮件不带秘密。直播会议不能加密，加密会议也不能生成纪要。
- **访客凭链接加入** — 默认关闭。为某场会议打开后，没有账号的人凭一条单独的访客链接加入：直接进，或在门口等主持人放行。
- **主持人的工具** — 放行或拒绝、请人静音、移出某人、锁定会议、停止某人的屏幕共享、为所有人结束会议。人人可聊天、举手。这些都不保存。
- **直播会议** — 房间里最多八位发言人，不限人数的旁观者经 Cloudflare Stream 观看一路合成画面（发言人等大宫格，或共享屏幕加旁边一列发言人。每格压名字），延迟约十秒。谁可以旁观由组织者选定 —— 任何持有链接的人，或仅已登录的同事，靠签名播放地址落实到视频本身 —— 是否保留 Stream 的录像也由组织者选。在部署拿到 Stream 令牌与合成器镜像之前保持关闭，见下文权限表。
- **旁观者聊天与申请发言** — 画面旁边是观众之间、观众与台上的聊天（主持人和发言人在房间聊天的「观众」页签里看和回）、在看人数，以及「申请发言」按钮。主持人点「允许」，就给这一位观众发一张入场券：凭它以发言人身份走进会场 —— 不看访客开关、不进等候室、不受锁定限制，但受发言人上限 —— 离开会场就回到观看。未登录的观众要先留名并过一次 Turnstile 才能说话，名字旁标「访客」。主持人可以撤下一句，或禁言说这句的人。聊天可按会议关掉。申请发言照常。
- **邀请就是邮件** — 邀请从组织者自己的邮箱发出：在这里有账号的人直投收件箱，其余人走发信通道。定了时间的会议附带日历文件（`.ics`）。会议可以预约，也可以是一间链接长期有效的常驻会议室。
- **录制进主持人的网盘** — 默认关闭，须由组织者允许。主持人的浏览器按会议的画幅录下画廊（有人共享屏幕时录屏幕）和所有人的声音，录成 MP4，并且**边录边传** —— 散会时合上笔记本，丢的是最后几秒，而不是整场会。录制期间所有人都能看到「正在录制」标记。
- **文字稿与纪要** — 开始录制时单独勾选。声音由 Workers AI 的语音模型转成文字（先滤掉静音，所以不会为沉默编造内容），再由该域名的对话模型写成摘要、要点、决定与待办，以 Markdown 存在录像旁边。主持人先过目，觉得可以发，再一键寄给受邀人。

### 通用功能

- **管理后台** — 分域名统计、邮箱与别名管理、品牌设置、网盘配额、未匹配来信查看、审计日志。
- **迁移工具** — 从 Zoho / Outlook 等导入 `.eml`，也能把邮箱导出回本地。附带一个用 Microsoft Graph API 拉取 Microsoft 365 邮箱的 PowerShell 脚本。
- **9 种界面语言** — 30 套内置主题，明暗自动切换，界面与正文字体可自选。
- **手机有自己的版式** — 抽屉代替侧栏、底部动作单代替右键菜单、相册式看图左右滑、保存走系统分享面板、
  顶栏跟着滚动收放。横屏按手机对待，而不是当成一台小桌面。

---

## 技术特点

下面这些之所以存在，是因为 Workers 运行时解不了图、不能拿一秒 CPU 去解析、并且搬多少字节
就计多少费。出路是别去搬没人会读的字节，把重活交给那台已经在看这个文件的浏览器。

- **自己人之间的邮件根本不出你的账号。** 同一部署内邮箱之间的信直接投递 ——
  不走发信通道、没有出网流量、不计费，也不会有第三方看到它。
- **部分失败不会变成重复投递。** 外发走 outbox 表，自带指数退避重试。
  一封信部分收件人成功、部分失败时，只补发还没成的那几个。
- **搬迁旧邮箱不花服务端一分 CPU。** `.eml` 在浏览器里解析，用的是和 Worker 同一个解析器的同一版本 ——
  这样附件顺序一致，下载时仍能按索引回到原文里定位。
- **一份 50 MB 的 Word 文档只花几百 KB。** docx / pptx / xlsx 本质是 zip 包，全部按 HTTP Range 读：
  先读文件尾拿到中央目录，再只取真正需要的部件。里面的照片从不下载，因为正文在另一个部件里。
  开销应该按"读了哪些部件"算，而不是按文件大小算。
- **一本 80 MB 的工作簿，打开只用读出标签名的时间。** 开头只读那几个很小的头部部件，
  每张工作表等到有人点它才解压解析。十七张表只付一张表的成本。
- **在一百页幻灯片里猛甩一下，只会构建两页，而不是一百页。** 用监听器的话，划过的每一页都会
  排进队列，其中九十九页早已被读者甩在身后。所以这里不排队：两个构建器并行，谁空下来就问
  一次"视口**现在**在哪"，取最近的未构建页 —— 用二分查找定位，一千页也只要十次测量。
- **GB 级 solid 块只用几十 MB 内存就流过去了。** LZMA1/LZMA2 解码器是手写的，且天生可续传：
  滚动输入不够或字典窗口攒够待排水的输出时，它在干净的符号边界暂停，之后从暂停点精确继续。
  每比特的热路径上完全没有 Promise。
- **压缩包里的视频可以直接播。** 一个 service worker 掌管私有的 URL 空间，直接应答播放器自己
  发出的 Range 请求：store 存放的条目纯偏移平移到 R2 —— 真正的 Range 流式播放，零解码零缓冲。
  压缩过的则用带背压的顺序解码流。
- **加密压缩包能打开，而密码留在这个标签页里。** 7-Zip 自家的 KDF（对 2^N 轮做一次连续的
  SHA-256）配 WebCrypto AES-CBC，老式 zip 走经典的三密钥 ZipCrypto 流。
  密码相关的东西一个字节都不外发。
- **缩略图由上传端生成，不由服务端。** 图片居中 cover 裁切。视频在多个位置抽帧，留下的那一帧
  既不过曝也不发黑，**并且**平均 |拉普拉斯| 最大（细节最多）。PDF 用自托管的 pdf.js 渲染首页。
  文本文件排版到一张白纸上。产物固定是 WebP 480×360、不超过 100 KB —— 两项服务端都会复核。
- **一套读取栈，两扇门。** 登录态网盘和公开分享页透过不同端点读同一批节点，
  于是列表之后的一切 —— 预览层、压缩包浏览器、流式 worker —— 都是同一份代码在同一批字节上跑。
  一个 docx、一套幻灯片、一个加密 7z，收到链接的人看到的行为和所有者完全一致。
- **API 只回错误码，不回句子。** 失败一律是 `{"error": "e_bad_email"}`，句子由读者的浏览器
  按读者的语言渲染。全产品九种语言只有一份翻译表，API 也干净得可以给其它客户端直接用。
- **内置压缩包和 Office 文档读取器。** CFMail 自行实现了 ZIP、LZMA 和 Office 文件读取功能。`public/` 下的客户端使用 ES 模块。随项目提供的 Web Awesome、Quill、pdf.js、postal-mime 等浏览器端库列在[第三方组件许可声明](THIRD-PARTY-NOTICES.md)中。

---

## 前置条件

| 前置条件 | 说明 |
|---|---|
| **Cloudflare 账号** | 域名必须用 **Cloudflare DNS**（完整 zone）。Email Routing 不支持 partial/CNAME 接入 |
| **Workers 套餐** | 免费版能跑起全部功能，唯独对外发信不行 —— 见下表 |
| **Node.js** | `package-lock.json` 中锁定的 `wrangler` 版本要求 Node.js 22 或更高版本 |
| **Docker** | 只有重建媒体编解码器（`npm run libav`）时才要。克隆下来就已经带着建好的文件，安装和部署都用不到 |

### 免费版与付费版

| 功能 | Workers 免费版 | 说明 |
|---|---|---|
| 收信（Email Routing） | ✅ 免费，不限量 | |
| 网页端、API、D1、R2 | ✅ 有免费额度 | D1 5 GB，R2 10 GB |
| 网盘 | ✅ 可使用免费额度 | 与邮件共用同一个 R2 桶，10 GB 是两边合计 |
| 会议 | ✅ 可使用免费额度 | Realtime 每账号每月 1000 GB 出向流量免费，之后 $0.05/GB。6 人 720p 约 6 GB/小时。32 人约 60 GB/小时 |
| **对外发信** | ❌ **需要 Workers 付费版** | 使用 [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/platform/pricing/) 向任意收件人发信需要付费版 |

收信和站内互发在免费版上完全可用。要给外部世界发信，需要 **Workers 付费版（每月 $5，含 3000 封）** —— 或者改接 SES / Resend，继续留在免费版。**如果你本来就在用 Cloudflare Workers 付费版，那么不会增加任何订阅费用** —— CFMail 跑在你已有的套餐里。从零开始的小团队大致成本：**每月 $5**，加上 R2 超过 10 GB 的部分（每 GB 每月 $0.015）。同一部署内邮箱之间的往来邮件不走发信通道，不计费。

---

## 快速开始

下面全部是**终端命令**，在命令行里一行一行敲。写法按 bash/zsh（macOS、Linux、Git Bash、WSL），PowerShell 里也能直接用，只有一点：Windows PowerShell 5.1 不认 `&&`，把那两条拆开分别执行。

将 `<your API token>` 替换为你的 [Cloudflare API 令牌](#api-token-权限)，将 `example.com` 换成你的域名。也可省略 `--token <your API token>`，按提示输入令牌。

```bash
git clone https://github.com/jiapw/cfmail.git
cd cfmail
npm install --omit=dev
npm run deploy -- --token <your API token> --domain example.com --entry mail
```

`npm run deploy` 会建数据库和存储桶、生成你的 `wrangler.jsonc`、跑迁移、发布 Worker、为该域名启用 Email Routing 并把 catch-all 指向 CFMail。之后打开 `https://mail.example.com` 创建第一个管理员账号。

`--omit=dev` 跳过只有开发才需要的东西（TypeScript、测试工具、主题色板源）——安装和部署所需的一切，包括 `wrangler` 和浏览器端 bundle 的构建，都是正式依赖。要改代码就直接 `npm install`。两种装法结束时都会同步 `public/vendor/` 并逐步说明它做了什么。

- **token 默认不保存 —— 除非你要求。** 默认它只用于这一次运行，通过子进程的环境变量交给 `wrangler`，不写进 `wrangler.jsonc`、不写进任何 dotfile、不打印到日志，关掉终端就没了。（不想让它留在 shell 历史里，也可以放在环境变量 `CLOUDFLARE_API_TOKEN` 里。）交互式输入 token 时，脚本会在验证通过后问一句要不要存到 `.env.deploy.token`，下次就不再问。这个文件按名字写进了 .gitignore、只留在你机器上、优先级低于 `--token` 和环境变量，删掉它即撤销。
- **重复运行是安全的。** 每一步都先查账号：已有的数据库和存储桶直接复用，绝不重建。迁移只做加法。升级也是这么做 —— `git pull` 之后跑同一条命令。
- **加域名**就是换个 `--domain` 再跑一次。`--entry` 会被记住，只需在第一次给。
- **会议与直播**也由这同一条命令办好，办到 token 允许的程度：有 **Account API Tokens · Edit** 就全部办好，没有就先问你怎么办（见「部署令牌不能建令牌时」）。每个域名都默认关闭，由管理员打开。
- **`--dry-run`** 会把打算做的事完整报一遍，不做任何改动。
- **在终端里可以省略参数**。运行 `npm run deploy` 后，脚本会提示你输入令牌，首次安装时还会询问域名和入口子域。迁移和发布前会要求确认（`--yes` 可跳过）。如果需要在 Cloudflare 控制台补充权限、添加域名或开通付费套餐，脚本会给出操作提示。完成后按回车即可重新检查。非交互模式下必须提供所需参数，全程无需确认。

> **`npx` 和 `wrangler` 是什么？** `npx` 是 Node.js 自带的命令，作用是直接运行 `node_modules` 里的命令行工具，不用全局安装。`wrangler` 是 Cloudflare 官方 CLI，是本项目的正式依赖，安装时就装好了。`npm run deploy` 会替你调用它。后文那些 `npx wrangler …` 是留给偶尔手工操作用的。不需要另外装任何东西，也不需要登录 —— 认证靠你传进去的那个 token。

token 从哪来：**Cloudflare Dashboard → My Profile → API Tokens → Create Token → Custom token**，权限按下面的表格勾。账号级 token（Manage Account → API Tokens）同样可用。

之后加域名、升级，都是同一条命令：

```bash
npm run deploy -- --token <token> --domain another.com   # --entry 沿用第一次的前缀
git pull && npm install --omit=dev && npm run deploy -- --token <token>
```

### 入口子域在哪里指定

只有**一处**权威来源：`wrangler.jsonc` 里的 `routes` 数组，其余都跟着它走。

```jsonc
"vars": {
  "APP_ORIGIN": "https://mail.example.com"      // 用于邀请和密码重置链接
},
"routes": [
  { "pattern": "mail.example.com", "custom_domain": true },
  { "pattern": "mail.another.com", "custom_domain": true }
]
```

- 前缀由第一次的 `--entry` 决定。之后每次运行都从 `routes` 里读回来，保证各域名一致，你也不用再传第二遍。
- 部署会拿 `routes` 跟线上自定义域对账，不在数组里的域名会被摘掉。`npm run deploy` 会防止你误伤：线上有、文件里没有的入口域，发布前会被补回数组。确实要下线某个域名时，加 `--prune-domains`。
- `APP_ORIGIN` 是邀请链接和密码重置链接的指向。`npm run deploy` 会让它始终等于第一条 route，不用你手工维护。
- 格式必须是 `<子域>.<域名>`：脚本靠"去掉最左一段"推导 Cloudflare zone。

---

## API Token 权限

Cloudflare Dashboard → **My Profile → API Tokens → Create Token → Custom token**。**Manage Account → API Tokens** 下创建的账号级 token 同样可用。

### 省事的办法

手工勾十几项权限是安装里最烦人的一步，而且每当新功能多要一项，就得再来一次。所以有一条捷径：给 token 加上 **Account · Account API Tokens · Edit**（用户级 token 则是 **User · API Tokens · Edit**），其余一项都不用勾。`npm run deploy` 会读这个 token 自己的策略，**发现缺什么就往 token 上加什么** —— 每加一项都在屏幕上报出名字 —— 然后继续。以后的版本多要一项，下一次部署也会自己补上。靠同一项能力，它还会自己建好直播会议留在 Worker 里的那个窄权限 token，那个也不必手工去建。

> 代价是什么：有权编辑 token 的 token 能给自己它的主人能给的一切，所以它就是整个账号的钥匙，要按钥匙来保管 —— 放在你自己机器的 `.env.deploy` 里，绝不进 CI 日志或聊天记录。它做的事没有一件是悄悄的：每加一项权限都会打印出来，dashboard 里这个 token 的策略也始终如实显示结果。更愿意每项权限都自己给？那就别加这一项：部署脚本只会**报出**缺什么、等你加好、再查一遍 —— 下面几张表就是完整清单。

### 必需

| 范围 | 权限名称 | 访问级别 | 用途 |
|---|---|---|---|
| Account | **Workers Scripts** | Edit | `wrangler deploy`、`wrangler secret put` |
| Account | **D1** | Edit | 建库、跑 migrations |
| Account | **Workers R2 Storage** | Edit | 建桶、读写原始邮件 |
| Zone | **Zone** | Read | 按域名查 zone id |
| Zone | **DNS** | Edit | 绑定入口自定义域、下发邮件记录 |
| Zone | **Email Routing Rules** | Edit | 启用 Email Routing、设 catch-all |
| Zone | **Email Sending** | Edit | 开通对外发信 |
| Zone | **Workers Routes** | Edit | 把自定义域挂到 Worker 上 |

> 少了 **Email Sending** 这项，其余一切照常、收信也正常 —— 但这个域名发不出信，最先坏掉的是发往新同事私人邮箱的那封验证码。`npm run deploy` 遇到这种情况会明确说出来。

### 可选

| 范围 | 权限名称 | 访问级别 | 适用场景 |
|---|---|---|---|
| Account | **Turnstile Sites** | Edit | 运行 `scripts/setup-turnstile.mjs` 时需要。在控制台中查找 “Turnstile Sites” |
| Zone | **Zone WAF** | Edit | 运行 `scripts/push-ratelimit.mjs` 时需要 |
| Account | **Calls** | Edit | 会议功能。`npm run deploy` 会创建会议所需的 Realtime SFU app 与 TURN key 并存入 Worker。新版面板把这项权限列为 **Realtime** |

**部署令牌不能建令牌时**，如果会议或直播配置尚不完整，部署脚本会在创建资源之前提示你从以下三种方式中选择一种。如果已授予 **Account API Tokens · Edit** 权限，脚本会自动完成配置。

1. **另交一个会议/直播专用的令牌** —— 给它 **Account · Calls · Edit**（会议：用来建 Realtime app，只用一次）和 **Account · Stream · Edit**（直播：留在 Worker 里），别的都不要。只会要还缺的那几项。部署会查明这个令牌能做什么并说出来。事先指定：`--meet-token <令牌>`。
2. **关闭会议或直播** —— 部署脚本将选择写入 `vars.MEETINGS`，Worker 读取此配置，后续部署无需再次选择。`--meetings off` 关闭两项功能，`--meetings no-live` 只关闭直播，`--meetings on` 重新启用。
3. **给部署令牌加上 Account API Tokens · Edit** —— 部署会等你在 dashboard 里改好，查一遍，然后自己把一切建好。

不在终端里时什么都不问：把三条路连同参数打印出来，缺的部分这一次保持关闭。邮件、网盘和其余一切照常安装。

**直播会议**（少数发言人 + 不限人数的旁观者）还需要两样东西。和备份一样，它们是单独要的，因为它们最终会留在 Worker **里面**：

| 所需资源 | 配置方法 | 用途 |
|---|---|---|
| 会议/直播专用的第二个 API token：**Account · Stream · Edit**。只有在还要由它来建会议的 Realtime app 时，才再加 **Account · Calls · Edit** | 部署 token 有权编辑 token 时什么都不用做（见上文「省事的办法」），部署会自己建。否则部署会问你（见上文「部署令牌不能建令牌时」），或者事先用 `npm run deploy -- --meet-token <token>`（旧名 `--stream-token`）给一次即可 | Worker 要为每场直播建一个 Stream live input、给播放地址签名、删除没人要保留的录像。它作为 Worker secret 存放，所以刻意**不是**部署 token —— 后者能改写整套部署。同一次运行还会创建 Stream 签名钥匙和给合成器入场券签名的钥匙 |
| 合成器镜像 | `container-meet/published.json` 存在之后什么都不用做：默认用已发布的镜像，仍在用部署脚本自己放进去的镜像的部署也会换过去。`npm run deploy -- --meet-image <引用>` 可指向别的镜像（一次即可，配置会记住） | 旁观者看的是一路画面，由 `container-meet/` 构建的容器合成。容器使用 GStreamer，无需浏览器，启动时下载 Cisco 的 OpenH264 二进制文件作为 H.264 编码器。没有已发布的镜像时就没有默认值：自行构建并推到 Cloudflare 拉得到的地方 —— `npx wrangler containers build container-meet -t cfmail-meet:<tag> -p` 会把它放进你自己账号的镜像仓库。许可见 [第三方组件许可声明第 4 节](THIRD-PARTY-NOTICES.md#4-container-images--容器镜像) |

> Stream 需要先在账号上开通（dashboard → Stream），按存储分钟与观看分钟计费。**凡是允许人观看的直播，Stream 都会录像** —— 关闭录制的 live input 根本不出视频 —— 所以直播进行期间会计入账号的存储分钟。结束后录像按组织者的选择保留或删除。容器只在会议开播期间运行。

> 全新的 Cloudflare 账号还没占下自己的 `<名字>.workers.dev` 子域，而在占下它之前 Cloudflare
> 根本不收 Worker —— 部署会停在 *"You need a workers.dev subdomain in order to proceed"*（10063）。
> `npm run deploy` 现在会替你占，并问一句叫什么（这个名字是永久的，该账号今后托管的其他东西
> 也共用它。CFMail 本身不从它提供任何服务 —— 邮件客户端住在你自己的域名上）。

> **Zone Resources 选 All zones**，或至少包含你要接入的全部域名。改完权限约 1 分钟生效，别急着重试。

---

## 部署细节

### 1. `npm run deploy` 的执行步骤

按顺序，每一步动手前先读账号当前状态 —— 所以跑两次和跑一次结果一样：

| 步骤 | 为什么可重复 |
|---|---|
| 校验 token、确定账号 | 只读。token 能看到多个账号时拒绝猜，要你用 `--account` 指定 |
| 检查是否已存在名为 `cfmail` 的 Worker、数据库和存储桶 | 只读。如果资源已存在，但本地没有 `wrangler.jsonc`，脚本会停止以免覆盖现有部署。确认要接管这些资源后，使用 `--adopt` |
| 会议与直播：打算怎么办 | 不回答就只读。带 Account API Tokens · Edit 的 token 什么都不问。不带的，在会议所需的东西还缺着时让你三选一 —— 另交一个专用 token、关掉它们（`vars.MEETINGS`）、或加上那项权限（见「部署令牌不能建令牌时」） |
| 建 D1 与 R2 | 只在缺失时建。已有的直接复用，数据不动 |
| 写配置文件 | 由模板加你的参数生成：填好 `account_id`、`database_id`、`APP_ORIGIN`，追加 route，并加上两个容器 —— 备份与直播合成器 —— 指向它们已发布的公共镜像（`container/published.json`、`container-meet/published.json`），所以什么都不用构建 |
| 保住线上已有的入口域 | 线上绑了但配置里没有的，补回数组 —— 新 clone 不会把它没见过的域名摘掉 |
| 跑迁移 | 迁移只做加法。wrangler 只跑没跑过的，脚本事后再查一遍确认没有遗留 |
| 发布 Worker | 同样的代码，同样的结果 |
| 会议：Realtime app 与 TURN key。直播：Stream token、签名钥匙、合成器入场券钥匙 | 只在 Worker 里还没有时才建，一拿到就存 —— 它们只发一次。会议或直播已关闭的部署跳过 |
| 启用 Email Routing、catch-all 指向 Worker | 已开启就跳过。catch-all 本身是 `PUT` |

`wrangler.jsonc` **不在仓库里** —— 它含你的 account_id、database_id 和域名，由 `npm run deploy` 生成。丢了也不要紧：下次运行会照着账号里的现状重建。

### 2. 接入另一个域名

```bash
npm run deploy -- --token <token> --domain another.com
```

同一条命令，换个 `--domain`。它会启用 Email Routing（下发 MX/SPF）、把 catch-all 指向 Worker、把 `<入口子域>.<域名>` 加进 `routes` 并重新发布 —— 自定义域就是这样绑上去的。

> **注意**：启用 Email Routing 会接管该域名的 MX 记录，catch-all 也会被改指向 Worker。如果这个域名原本在收信（比如转发到某个私人邮箱），那就会停。接入前先看一眼该域名现有的 Email Routing 规则。

用了 Turnstile 的话，接完域名再跑一次 `node scripts/setup-turnstile.mjs`：widget 只对自己允许列表里的主机名作答，新的入口主机还不在里面。脚本会同步列表且不动 sitekey，不需要重新部署。

### 3. 安全加固（可选，建议启用）

```bash
export CLOUDFLARE_API_TOKEN=<token>   # PowerShell: $env:CLOUDFLARE_API_TOKEN="<token>"
node scripts/setup-turnstile.mjs      # 创建并配置 Turnstile 组件
node scripts/push-ratelimit.mjs       # 向每个域名推送边缘限流规则
npm run deploy -- --token $CLOUDFLARE_API_TOKEN
```

- **Turnstile** 保护登录、密码重置、邀请注册三处。两半都由脚本自己搞定：secret 经 `wrangler secret` 灌进 Worker（不打印、不落盘），公开的 sitekey 由脚本写进 `wrangler.jsonc` 的 `vars`，不需要手动粘贴。**两者齐了才启用** —— 想紧急停用，删掉 `TURNSTILE_SITEKEY` 重新部署即可。
- **限流** — 认证接口每 IP 5 次/10 秒。免费版每 zone 只允许 1 条规则、窗口固定 10 秒，脚本已按这个限制写好。

---

## 日常使用

### 管理员

打开 `https://<entry-subdomain>.<your-domain>/#/admin`。

| 选项卡 | 功能 |
|---|---|
| **总览** | 分域名的邮箱数、邮件数、存储量、最后活动时间 |
| **域名与邮箱** | 添加域名、建邮箱和别名、授权成员、设品牌。也可**清空邮箱内容**或**注销整个邮箱** |
| **用户** | 全部用户、撤销所有设备登录、注销账号 |
| **邀请** | 生成注册链接。先选类型：单人一次性，或整队人共用直到过期。单人链接再选限不限定邮箱名、限不限定使用者 |
| **网盘** | 按域名开启网盘、设默认配额、单独调整某个用户 |
| **会议** | 按域名开启会议。设定一场会议的人数上限与视频画幅上限 |
| **未匹配来信** | 发给不存在地址的邮件，展示前剥掉远程图片 |
| **导入工具** | 把旧服务商导出的 `.eml` 搬进来 |
| **导出工具** | 把邮箱写回本地目录 |
| **审计日志** | 谁做了什么，可下载 CSV 或 JSONL |
| **备份** | 打开每晚的自动备份、选时刻、下载任意一份包，或把它们全部同步到本地目录 |

### 普通用户

用**注册时的个人邮箱**或**你作为所有者的企业邮箱**登录都行 —— 两者共用同一个密码。
没有邮箱可用来注册的同事不必去弄一个：管理员建邮箱时一并建登录，企业地址本身就是账号。

除常规收发外：全文搜索、会话聚合、富文本编辑（图片在浏览器端缩放）、每用户可选字体、明暗自动、9 种界面语言。

如果所在域名开了网盘，导航栏上会有网盘入口 —— 两个子系统是并列关系，不是一个套在另一个里面。任一入口都可以右键在新窗口打开。你的网盘空间跨域名归你个人，不随邮箱域名分裂。

### 邀请成员

1. 管理后台 → **邀请** → 生成链接
2. 把链接发给同事
3. 对方设密码、输入发到其个人邮箱的验证码，就进来了

---

## 备份

默认关闭。在后台 **备份** 页签打开、选好时刻，此后每天邮件一侧的数据会被打成一个文件，
你可以下载下来放到任何地方。

### 备份包内容

```
daily/2026-08-23.7z   本月的一天，包含 22 张表的 SQL 导出和当天的邮件原件（含附件）
monthly/2026-07.7z    本年已结束的一个月份，结构与日包相同
yearly/2025.7z        已结束的一年，结构与日包相同
```

每个包内部形状一致 —— `database.sql`、`manifest.json`，加上摊平放着邮件原件的 `mail/` ——
所以任何一个包的恢复方式都一样。邮件按它自己显示的时间归档（就是邮件界面上那个时间），
而不是字节落地的日子：导入十年的邮件，归进十年的包，而不是一个以某个下午命名的巨型文件。
每封信只出现在一个包里。每月 1 号把上月各日包解开摊平、重新压成一个月包。
每年 1 月 2 号同样折出年包。所有存档都写入 R2 的低频访问（Infrequent Access）存储类别。

导入的邮件不会自动进包：它等着备份页的**补档**。补档会列出还不在任何包里的邮件 ——
导入的，以及自动备份错过的日子 —— 按每封信自己的时间归入所属的包。包已存在就并进去。

合并后的备份包上传成功后，系统才会删除参与合并的日包或月包。

按 **UTC+0** 切分，每次备份的是刚结束的那一天。不含网盘、AI 助手、登录态和短期令牌 ——
恢复一个登录态不叫恢复数据。

### 备份的运行环境

在容器里，不在 Worker 里。Worker 只有三十秒 CPU、128 MB 内存，而且没有 LZMA。
这个任务用 7-Zip 压缩，该跑多久跑多久。Worker 负责起容器、每分钟问一次进展、
一做完立刻停掉 —— 还在跑的容器是还在计费的容器。

容器没有 binding，所以它自己够到 Cloudflare：R2 走 S3 接口，D1 走 REST，共用一个 token。
R2 的 S3 凭据是推导出来的（access key = token 的 id，secret = token value 的 SHA-256），
所以一个 token 就够。

### 启用备份

给部署一个备份 token，其余它自己来：

```sh
node scripts/deploy.mjs --token <deploy token> --backup-token <backup token>
```

**不需要 Docker、不需要镜像仓库账号、没有东西要构建。** 容器镜像已经为所有人发布好了，
引用写在 `container/published.json` 里，由 Cloudflare 自己去拉 ——
公共镜像不需要任何凭据，而且拉取发生在 Cloudflare 的机器上，不在你这里。

那个文件还记着推送镜像时 `container/` 的哈希。你改动了 `container/` 里任何东西，
部署会说一句"发布的镜像已不代表你 checkout 里的源码"，然后照旧用它 ——
因为那句话是说给改动它的人听的，不是让一次安装停下来的理由。
`--backup-image <引用>` 指向你自己构建并发布的镜像。**部署自己从不构建任何东西。**

发布那个镜像是维护者的事，只在 `container/` 变动时做：

```sh
node scripts/publish-image.mjs --repo docker.io/<namespace>/cfmail-backup
```

直播合成器（`container-meet/`）也照此发布，在它变动时做。命令会写下 `container-meet/published.json`，
此后部署默认用那个镜像，除非另行指定（`--meet-image`）：

```sh
node scripts/publish-image.mjs --image meet --repo docker.io/<namespace>/cfmail-meet
```

`--backup-token` 与 `--token` 分开是有意的：部署 token 只活在那一次运行的内存里，
而备份 token 会作为 secret 长期留在 Worker 里。给它 **Account → D1 · Read** 和
**Account → Workers R2 Storage · Edit** 就够，别的一概不需要。

备份 token 没给，后台会直说，开关也开不起来。而容器是**等到确实有一个存在的镜像**才写进配置的：
指向没人推送过的镜像会让**整个部署失败** —— 连收发信一起 —— 报出来的还是一句关于 Worker 版本、
与真正原因毫不相干的错。容器、绑定与 migration 三样一起写入，就在它们有东西可指的那一刻。

容器一旦进了配置，**即使你不碰备份，`wrangler dev` 也要环境里有 API token**。
有 `.env.deploy` 就够了。本地开发仍然不需要 Docker。

### 恢复

```sh
node scripts/restore.mjs --token <token> --from daily/2026-08-23 --dry-run
```

它取回压缩包、打开、写回行数据、把邮件原件按原始存储 key 放回去，最后重建全文索引。
**它从不删除**：对着活库跑是补上缺的，更新的东西原样留着。先用 `--dry-run` 看一眼。

不过这个包不依赖那个脚本。`database.sql` 就是普通 SQL dump，`mail/` 就是一堆文件，
任何解压工具加一条 wrangler 命令也够：

```sh
npx wrangler d1 execute cfmail --remote \
  --command "INSERT INTO messages_fts(messages_fts) VALUES('rebuild')"
```

索引有意不进备份：它是从 `message_texts` 派生的，而且 D1 根本拒绝导出含虚拟表的数据库 ——
这也正是备份显式点名那 22 张表、而不是"全都要"的原因。

---

## 架构

```
发件服务器 ──MX──▶ Email Routing (catch-all) ──▶ Email Worker
                                                  ├─▶ R2（原始 .eml）
                                                  └─▶ D1（元数据与全文索引）

浏览器 ◀──HTTPS──▶ Worker（静态单页应用 + Hono API）◀──▶ D1 / R2
                     ├─ 站内收件人 ──▶ 账号内直接投递
                     └─ 外部收件人 ──▶ outbox 表 ──▶ 定时任务 ──▶ CF Email Sending / SES / Resend
```

- 一个 Worker 提供三个入口。`fetch` 处理网站和 API 请求，`email` 负责收信，`scheduled` 每分钟处理发件队列、解析重试和清理任务。
- 一个 D1 数据库存储账号、权限、邮件元数据、FTS5 索引、网盘目录树和审计日志。一个 R2 存储桶保存原始 MIME、附件、上传文件、网盘内容和字体缓存。
- 不用 Queues，当前量级 outbox 表 + Cron 更简单。
- **网盘的字节在 R2，形状在 D1。** 内容按用户各占一个前缀，所以一个人的文件跨域名聚在一起。
  目录树、配额、分享、回收站都是表里的行。上传直传 R2（超过 90 MB 走分片），下载支持 Range，
  Worker 从不把文件缓进内存。
- **数据模型已为 IMAP 预留字段。** `folders` 包含 `uidvalidity` 和 `uidnext`，`messages` 包含在文件夹内单调递增的 `uid` 和标准 IMAP 标志。将来增加 IMAP 网关无需迁移数据。
- **API 只回错误码，不回句子。** 失败一律是 `{"error": "e_bad_email"}`，句子里要填值时带一个 `args` 数组，由浏览器按使用者的语言渲染成文字。全产品只有一份翻译表，API 也便于被其他客户端使用。

### 错误码

```
src/errors.ts               HttpError(status, code, ...args) 和 E(code, ...args)
public/assets/i18n/*.js     九种语言词典中的 e_* 词条
```

新增一个：`throw new HttpError(400, 'e_your_code', value)`，再把 `e_your_code` 加进九套词典。没有词条的码会退回一句通用提示，不会把 `e_your_code` 直接显示给用户。

### 账号模型

```
users（个人邮箱注册）──▶ grants（所有者 / 成员 / 只读）──▶ mailboxes（邮箱）──▶ domains（域名）
```

- 一个用户可挂多个企业邮箱。一个邮箱可授权多人。
- 登录标识符 = 注册邮箱**或**本人作为所有者的企业邮箱，共用同一份密码。
- 邮箱可以拥有自己的登录，整件事不牵涉任何私人邮箱：新建时勾「同时创建登录」，
  或对已有邮箱点「重置密码」，就会得到一个以企业地址为账号名的账户，并把生成的密码给你看一次。
  重置会同时结束该账号所有会话。这类账号**没有自助找回** —— 找回信会投进它自己打不开的那个邮箱 ——
  所以找回的方式是让管理员再重置一次。
- 初始化时创建一位全局管理员。每个域名还可设置域管理员。

---

## 发信通道

`MAIL_PROVIDER` 支持 `cf` / `ses` / `resend` / `dev`（`dev` 不真实外发，站内互发始终可用）。

### Cloudflare Email Sending（默认通道，公开测试中）

- 已配置 `send_email` 绑定，无需密钥。
- 每个发信域名要开通一次，`npm run deploy` 会替你做（`wrangler email sending enable <域名>`），DKIM/SPF/DMARC 和 bounce 记录自动下发。token 少了 **Email Sending · Edit** 时它会说明，你也可以到 Dashboard → **Compute → Email Service → Email Sending → Onboard Domain** 点一次。
- 付费版含 3000 封/月，超出 $0.35/千封。
- 单封 5 MiB、50 收件人/封。
- Beta 无 SLA。outbox 自带指数退避重试，部分失败时只补发剩余的，不重复投递。

### Amazon SES（约 $0.10/千封）

```bash
npx wrangler secret put AWS_ACCESS_KEY_ID
npx wrangler secret put AWS_SECRET_ACCESS_KEY
npx wrangler secret put AWS_REGION            # 例如 us-east-1
# 在 wrangler.jsonc 中将 MAIL_PROVIDER 设为 "ses" 并重新部署
```

在 SES 中验证每个发信域名（添加 3 条 Easy DKIM CNAME 记录），配置自定义 MAIL FROM 子域以对齐 SPF，并申请移出沙箱。DMARC 建议从 `p=none` 起步。

### Resend

```bash
npx wrangler secret put RESEND_API_KEY
# 将 MAIL_PROVIDER 设为 "resend"，并在 Resend 中验证发信域名
```

两个通道均已在 `src/send.ts` 中实现，修改配置即可切换。

---

## 迁移与管理工具

- **导入** — 选择含有 `.eml` 文件的文件夹。解析在浏览器中完成，不占用 Worker CPU。附带的 PowerShell 脚本 [Export-Mailbox.ps1](public/tools/Export-Mailbox.ps1) 通过 Microsoft Graph API 以只读权限导出 Microsoft 365 邮箱，支持断点续传和 9 种语言。
- **导出** — 把选中邮箱写成 `<邮箱地址>/<文件夹>/*.eml` 落到本地目录。服务端不打包。
- **审计日志** — 建删邮箱、清空、导出、撤销登录、查看未匹配来信等，可下载 CSV / JSONL。
- **邮箱生命周期** — 清空某个邮箱的内容，或连同所有者账号一起注销。

也可以在命令行运行以下命令导入邮件。

```sh
node scripts/import-eml.mjs --dir <folder> --mailbox <address> --cookie "sid=..."
```

---

## 安全与隐私

- 密码使用 PBKDF2-SHA256 迭代 100,000 次。会话令牌为 32 字节随机值，数据库只存储其 SHA-256 哈希。Cookie 设置了 `httpOnly`、`secure` 和 `SameSite=Lax`。
- 正文在沙箱 iframe 里渲染，不执行脚本。不可信发件人另加 CSP 掐断全部远程子资源。
- 附件走严格的内联白名单 —— 只有位图和 PDF 在浏览器里打开。SVG 和 HTML 绝不内联（那等于同源 XSS）。
- 为防止 CSRF，所有变更类请求都会校验 `Origin`，缺失时拒绝请求。
- 网盘预览沿用同一套规则：HTML/MHTML 进无脚本无联网的全沙箱框架，SVG 一律当图片，猜错文件 id 返回 404 而不是 403 —— 分享链接不会泄露背后有什么。
- 压缩包密码只在标签页内使用、从不外发：密钥派生与解密都在浏览器里经 WebCrypto 完成。
- **IP 仅用于已提交的表单和明确开启记录的分享。** 分享记录包含身份、IP 与大致位置，在你自己的 D1 保留 90 天，仅分享所有者可查看。
- Google Fonts 走**服务端代理**，浏览器从不直连，访客 IP 不会到达对方。

关于数据的存放位置以及哪些数据可能离开你的账号，详见 [PRIVACY.md](PRIVACY.md)。

---

## 已知边界

- Email Routing 限制入站邮件每封最大 25 MB，超限时发件人会收到退信。
- 考虑到 Cloudflare 的 5 MiB 上限和 Base64 编码约 1.37 倍的体积增长，外发单封上限为 3.6 MB。超过上限时发送会报错，草稿照常保存。
- 纯 webmail，暂无 IMAP/POP/SMTP 客户端接入。数据模型已为此预留，后续计划开发支持。
- 回收站和垃圾邮件 30 天后自动清空，临时上传 48 小时清理。**正文邮件不会自动删除。**
- 中日韩搜索走 LIKE，拉丁文走 FTS5。网盘搜索匹配文件与文件夹名，不搜内容。
- 导出工具依赖 File System Access API，只支持 Chrome / Edge。
- 网盘：单次上传上限 90 MB，更大的走 32 MB 分片。回收站 30 天后自动清空，在此之前仍占配额 —— 手动清空立即释放。
- 压缩包只读，内部不生成缩略图。zip 完整支持，含嵌套与 ZipCrypto。7z 支持 Copy、LZMA1、LZMA2、AES-256 及 delta/x86 过滤器，PPMd、bzip2、BCJ2 明确报"不支持"。不支持 rar。
- 预览是渲染器，不是原应用：docx 保留文字、表格和图片，但没有 Word 的分页（文件里根本没有"页"这个概念）。pptx 按形状树绘制。工作簿显示值和基本格式，每张表最多 800 行，截断时会给出提示。SVG 一律按图片渲染，绝不内联。

---

## 浏览器支持

桌面 **Chrome、Edge、Firefox、Safari**。平板 **iPadOS 与 Android**。手机有自己的版式，
不是把桌面挤小。iOS/iPadOS 上无论叫什么名字都是系统的 WebKit，所以 iPad 测一次，
Safari / Chrome / Edge / Firefox 就都覆盖了。

### 手机版式

手机横竖都是手机 —— 横屏不会被误当成一台小桌面。侧栏变成带遮罩的抽屉。右键菜单变成从屏幕
脚下升起的拇指高动作单。过去要双击的，点一下就开。顶栏随下滚收起、随上滚拉回。图片按相册
方式打开 —— 满屏、相邻的跟着拖动一起走、提前预载一对。保存走系统分享面板（「存储图像」/
「存储到文件」），取字节时有转圈、面板办完有提示。没有分享面板的地方，普通下载仍在。
首屏从 974 KB 降到 264 KB：词典按语言一次载一种，写信器和管理后台点到才加载。
导航只替换内容区 —— 外壳建一次就站着不动。

### 部分平台的功能限制

有两项能力在部分平台缺席，界面会说明是哪一种，而不是留下一个按下去没反应的按钮：

- **写入你指定的目录**（File System Access）只有桌面 Chromium 有。导出邮箱、备份同步、Gmail
  导入会说明并点名可用的浏览器。多文件下载退化为逐个下载。导入 `.eml` 则处处可用：
  它收的是多选文件，平板和手机同样喂得进。
- **在浏览器里重建媒体流**（MediaSource）在 iPhone 上没有 —— iPad 有。那里的 `.mkv` / `.wma`
  会明确说"不支持流式重建，可下载后用本机播放器打开"，而不是一直转圈。
  浏览器自己就能打开的格式不受影响。

凡是有替代品的一律静默替换。浏览器写不了私有存储时，压缩包缓存退回按请求解码。
缩略图沿一把格式梯子编码 —— 画布会编 WebP 就用 WebP，不会（Safari 从来没学会）就用 JPEG，
AVIF 在梯子上等着哪天有画布学会。服务端按魔数收下到达的那种。鼠标靠悬停和右键够到的动作，
触摸屏上同样够得到：每一行都带一个菜单按钮，网盘还有一个"选择模式"，让点一下变成加选。

---

## 界面与主题

- 界面组件使用 Web Awesome v3.11（Web Components），自托管在 `public/vendor/wa/`，由 `scripts/sync-vendor.mjs` 同步。图标在 `public/assets/icons.js` 中自行实现，未使用 Font Awesome 图标资源。
- 运行 `node scripts/build-themes.mjs` 可从 `@radix-ui/colors` 生成 30 套明暗主题。
- 域管理员按域名选主题。用户自己选明暗和字体。
- `public/assets/i18n.js` 从 `public/assets/i18n/` 按需加载当前语言。请同步维护 9 套词典。

---

## 版本与发布

版本号格式为 `主版本.功能.修复`。当前版本在 `src/version.ts` 中定义，显示在账号菜单和设置页。每次部署前更新版本号。

**发布清单**

开发前请运行 `npm install` 安装完整依赖。修改主题后运行 `node scripts/build-themes.mjs` 重新生成主题。接着运行 `npm run typecheck`，检查通过后执行 `npm run deploy -- --token <token>`。部署脚本会先应用新迁移。迁移失败或 `themes.css` 中的指纹与源文件不一致时，脚本会在发布前停止。

---

## 目录结构

```
migrations/                    # 按序号执行的 D1 数据库迁移
src/
  index.ts                     # fetch / email / scheduled 三个入口
  api.ts                       # 业务 API
  drive.ts                     # 网盘 API，涵盖目录树、配额、上传、分享
  forms.ts                     # 表单和答复
  meet.ts                      # 会议管理
  track.ts                     # 分享访问记录
  backup.ts                    # 备份调度
  admin.ts                     # 管理后台 API，涵盖统计、成员、邀请、导出和审计
  auth.ts                      # 会话、PBKDF2 密码、CSRF
  audit.ts                     # 管理员操作审计
  errors.ts                    # 错误码与 HttpError
  parse.ts                     # 收信解析入库
  send.ts                      # 发信流程，支持 CF / SES / Resend / dev
  mime.ts                      # 出站 MIME 构建
  fonts.ts                     # 字体服务端代理
  chat/                        # 实验性会话 agent
public/                        # 原生 ES 模块实现的单页应用
  assets/mail.js               # 邮件客户端
  assets/forms/                # 表单编辑和填写页面
  assets/meet/                 # 会议和直播
  assets/drive/                # 网盘前端，包含预览、缩略图和压缩包读取器
    preview.js doc.js pptx.js sheet.js thumb.js    # 各类渲染器
    rzip.js r7z.js lzma.js arcrypto.js arc.js      # ZIP / 7z 分段读取、LZMA 与解密
    arc-sw.js lazypage.js fsrc.js pub.js           # 流式处理、页面调度、字节源和分享页
  vendor/                      # 第三方浏览器库
  tools/Export-Mailbox.ps1     # M365 导出脚本
scripts/
  sync-vendor.mjs              # 安装后同步 public/vendor/ 并校验 libav 和主题构建产物
  deploy.mjs                   # 安装与升级，包括资源、配置、迁移、发布和邮件路由
  wrangler-config.mjs          # 读取 wrangler.jsonc，为其他脚本提供域名和区域信息
  setup-turnstile.mjs          # 建 Turnstile widget
  push-ratelimit.mjs           # 推限速规则
  build-themes.mjs             # 生成主题
  import-eml.mjs               # 命令行导入
  restore.mjs                  # 恢复邮件备份
container/                     # 邮件备份容器
container-meet/                # 直播合成器容器
```

---

## 许可

本项目采用 [MIT 许可](LICENSE)。第三方组件及其许可声明见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

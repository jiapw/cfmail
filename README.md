# CFMail — Enterprise Webmail on Cloudflare

**English** · [简体中文](README.zh-CN.md)

[Quick start](#quick-start) · [API token permissions](#api-token-permissions) · [Backup](#backup) · [Architecture](#architecture)

Run your company's email, forms, file storage and meetings in **your own Cloudflare account**. CFMail handles incoming mail, storage and the web client there.

MIT licensed ([LICENSE](LICENSE)). Data-flow and privacy details in [PRIVACY.md](PRIVACY.md).

> **No telemetry, no phone-home, no license server.** Grep the source and see for yourself.

---

## What you get

One sign-in and one navigation bar give you access to **Mail**, **Forms**, **Drive** and **Meetings**.

### Mail

Quick replies and full replies honor incoming `Reply-To`, falling back to `From` when absent. Replies to outgoing mail keep its original recipients. Check with `node --test scripts/test-reply-target.mjs`.

- **Multi-domain** — one deployment serves any number of company domains, each with its own branding and theme.
- **Gmail-style client** — threaded conversations, full-text search, folders, starring, shift-click range selection, batch actions, drag-and-drop attachments, a rich-text composer with inline images and multiple minimisable windows.
- **Shared mailboxes** — one mailbox can be granted to several people (owner / member / read-only).
- **Invite-based signup** — single-use links for one hire, or a shared link a whole team registers through until it expires. Email verification either way.
- **Aliases and catch-all** — inbound addresses that map onto a real mailbox, plus a view of mail that matched nothing.

### Drive

- **Per-domain, off by default** — a domain admin turns it on and sets the default quota; individual users can be raised or lowered.
- **Google-Drive-style client** — grid and list views, breadcrumbs, drag to move (single tile or a whole selection, with a stacked drag image), marquee selection, shift-range and ctrl-marquee, right-click menus everywhere including empty space, starred / recent / shared-with-me / trash.
- **Drag a folder in** — the directory tree is walked and recreated; big files go multipart (90 MB single-shot, 32 MB parts above that) straight into R2.
- **Rich previews, no download** — text and code, Markdown, **docx** typeset onto a sheet, **pptx** drawn slide by slide, **xlsx/xlsm/csv/tsv** as a tabbed workbook, PDF, images, video, SVG, drawio, MHTML, and HTML in a fully sandboxed frame.
- **Archives as folders** — step into a `.zip` or `.7z` and browse it, preview what is inside, play a video straight out of it. Encrypted archives (7z AES-256, legacy ZipCrypto) open with a password that never leaves the browser.
- **Sharing** — a link per selection, either **internal** (signed-in, optionally restricted to one domain, viewer or editor) or **public** (no account, always read-only). Optional expiry, a note, revocation, and — for internal links — a list of which colleagues have joined, each removable one at a time.
- **Thumbnails for everything** — images, video frames, PDF first pages and text files all get one, generated in the browser at upload time.

### Share visit history

In Drive → Sharing Engagement, switch on tracking for an internal share or a public share with email verification. The owner can browse visits and their files/pages/playback/downloads. Visitors are told that access is recorded. Duration counts visible page time; returning after thirty minutes starts another visit, while an immediate reload by the same verified visitor continues it. Delivery retries are deduplicated. History is paginated, kept for 90 days, and can be cleared per share; deleting a share removes its history too.

Run `node --test scripts/test-share-tracking.mjs` for lifecycle, identity, retry, pagination and cleanup regression coverage.

### Forms

- **Surveys and feedback sheets, answered by mail** — design a form, hand out one permanent link, and every answer arrives in the inboxes you named as a message from the person who filled it in: their local time and time zone, the form version, their IP address with the country and city Cloudflare resolves it to, and every question with its answer. Keeping an additional copy is a per-form choice.
- **Fourteen question types** — short and long text, yes/no, single and multiple choice (each option with its own explanation), whole and decimal numbers, date, country, address, one or several files, one or several images. Every question can carry an explanation behind a **?** button.
- **Public or internal** — a public form takes a name and an email address, optionally proven by a code at submit time; an internal form is for signed-in members and fills their address in for them.
- **Subject templates** — `{sender}`, `{email}`, `{form}`, `{version}` and the key of any short-answer question, so the inbox sorts itself.
- **Where the answers go** — per form: mail only (nothing kept), keep in CFMail with a link in the mail, or keep and mail everything. Kept answers, files included, open from the form's own list for the designer and for whoever holds a recipient mailbox, and stay until deleted.
- **Multilingual by itself** — tick the languages to offer; a Workers AI model translates your texts (which model and which prompt is set once, under Admin → Models), the fill page opens in the visitor's browser language and lets them switch, and links can pre-fill answers (`#/f/<token>?name=…&q1=…`).
- **Versions, on/off, permanent links** — every saved change bumps the version and the answer mail says which one it was written against; a disabled form shows a notice at the same link; deleting is the only thing that ends a link. The fill page is shown in the look the designer chose -- palette, light or dark, typeface, text size -- and visitors pick only their language. A new form starts with the settings of the one made before it.

### Meetings

Off on every domain until an administrator switches it on (admin console → Meetings), and broadcast meetings have a switch of their own there. A deployment that has not been given what meetings need — a Realtime app, see the permissions below — shows no Meetings entry at all.

- **Voice, optional video, one screen at a time** — a meeting for up to 32 people (the ceiling is set per domain) on Cloudflare's Realtime SFU. Media goes browser to Cloudflare and nowhere else; the Worker only does the signalling, and nothing about who was in a call is stored.
- **Everybody the same, and as large as fits** — no "main speaker" and nothing to ask for: everybody's camera is the same kind of picture, laid out as the largest equal tiles the window allows (two people side by side on a wide screen, one above the other on a phone). The resolution chosen when the meeting is made — 480p, 720p or 1080p — is what a camera is sent at while two people talk; with more on screen it steps down by itself, so the traffic does not grow with the square of the room. One person at a time can share a screen, which then takes the large area with everybody beside it. A meeting can also be made audio-only.
- **End-to-end encryption** — a switch on a small meeting. The organiser's browser makes a secret and puts it in the meeting's link after the `#`, the part of an address browsers never send to a server; it is kept only on the devices that open that link, and the organiser passes the full link on themselves, by whatever way they trust. Sound and pictures are encrypted frame by frame in each browser (AES-256-GCM, a key per sender derived from the secret), so neither Cloudflare nor this server can read them. Invitation mails go out without the secret. Not available for broadcasts, and there are no minutes of an encrypted meeting.
- **Guests, by link** — off by default. Switched on for a meeting, people with no account join by a separate guest link, either straight in or waiting at the door until the host lets them in.
- **The host's tools** — let in or turn away, ask people to mute, remove somebody, lock the meeting, stop somebody's screen share, end it for everyone. Chat and raised hands for all; none of it is saved.
- **Broadcast meetings** — up to eight speakers in the room, and any number of people watching one composited picture (the speakers as equal tiles, or a shared screen with the speakers beside it; names under each) through Cloudflare Stream, about ten seconds behind. The organiser chooses who may watch — anybody with the link, or signed-in colleagues only, enforced on the video itself by signed playback addresses — and whether Stream's recording is kept. Off until the deployment is given a Stream token and a compositor image; see the permissions table below.
- **The audience can talk and ask to speak** — beside the picture, a chat among the viewers and with the stage (hosts and speakers read and answer it in an "Audience" tab of the room's chat), a head count, and a button to ask to speak. A host who says yes sends that one viewer a ticket; it walks them into the room as a speaker — past the guest switch, the waiting room and a locked door, though not past the speaker limit — and back to watching when they leave. Viewers who are not signed in give a name and pass Turnstile once before they can say anything, and their names are marked as a guest's. Hosts can take a line down or silence whoever wrote it. The chat can be switched off per meeting; asking to speak stays.
- **Invitations that are mail** — sent from the organiser's own mailbox: straight into the inbox of anybody with an account here, out through the sending channel for anybody else, with a calendar file (`.ics`) when the meeting has a time. A meeting can be scheduled, or be a permanent room whose link never stops working.
- **Recording into the host's Drive** — off unless the organiser allows it. The host's browser records the gallery (or the shared screen, while there is one) with everybody's sound, at the meeting's resolution, as an MP4 that is uploaded *while* it is being made — a laptop closed on the way out costs the last few seconds, not the meeting. Everybody sees a "Recording" mark while it runs.
- **Transcript and minutes** — a separate tick when starting a recording. The sound is put into words by the speech model on Workers AI (silence is filtered out first, so nothing is invented for it), summed up by the domain's chat model into summary, points, decisions and action items, and saved as Markdown next to the recording. The host reads the minutes first, and mails them to the invitees with one click if they are fit to send.

### Shared features

- **Admin console** — per-domain stats, mailbox and alias management, branding, Drive quotas, unrouted-mail inspection, audit log.
- **Migration tools** — import `.eml` from Zoho / Outlook / anywhere, export mailboxes back to a local folder. Includes a PowerShell script that pulls a Microsoft 365 mailbox via the Microsoft Graph API.
- **9 UI languages**, 30 built-in themes, light/dark/auto, and a font picker for interface and body text.
- **A phone layout of its own** — drawers instead of sidebars, bottom action
  sheets instead of context menus, an album-style photo viewer with edge-to-edge swiping, the
  system share sheet for saving files, and a top bar that rides the scroll. Landscape is treated
  as a phone, not a small desktop.

---

## Implementation highlights

Most of these exist because the Workers runtime cannot decode an image, cannot spend a second
of CPU on a parse, and charges for every byte it moves. The way out was to stop moving bytes
that nobody reads, and to do the heavy work in the browser that is already looking at the file.

- **Mail between your own people never leaves your account.** A message from one mailbox to
  another in the same deployment is delivered directly — no sending provider, no egress, nothing
  billed, and nothing about it visible to a third party.
- **A partial send never turns into a double send.** Outbound mail goes through an outbox table
  that retries with exponential backoff and, when a send is accepted for some recipients and
  refused for others, re-sends only to the ones still outstanding.
- **Importing an old mailbox costs the server nothing.** The `.eml` files are parsed in the
  browser, by the same parser at the same version the Worker uses — so attachment order matches
  and downloads can still locate parts by index in the original message.
- **A 50 MB Word document costs a few hundred kilobytes.** docx, pptx and xlsx are zip packages,
  and they are read over HTTP Range: the tail of the file gives the central directory, then only
  the parts actually needed are fetched. The photographs inside are never downloaded, because the
  text lives in a different part. Judge the work by the parts read, never by the file's size.
- **An 80 MB workbook opens in the time it takes to read its tab names.** Only the small header
  parts are read up front; each worksheet is inflated and parsed when someone actually clicks
  that tab. Seventeen sheets cost one sheet's work.
- **A flick through a hundred slides builds two pages, not a hundred.** A page observer would
  queue every slide that sweeps past, ninety-nine of them already behind the reader. So nothing
  is queued: two builders run at a time, and each one, when free, asks where the viewport is
  *now* and takes the nearest page not yet built — found by bisection, so a thousand pages cost
  ten measurements.
- **Gigabyte solid blocks stream through a few dozen megabytes of RAM.** The LZMA1/LZMA2 decoder
  is hand-written and resumable: it pauses at clean symbol boundaries when the rolling input runs
  low or the dictionary window holds enough undrained output, and continues exactly where it
  stopped. The per-bit hot path never touches a promise.
- **Play a video straight out of a zip.** A service worker owns a private URL space and answers
  the player's own Range requests: for stored entries by plain offset arithmetic onto R2 — true
  ranged streaming, zero decode, zero buffering — and for compressed ones with a sequential
  decode stream under backpressure.
- **Encrypted archives open, and the password stays in the tab.** 7-Zip's own KDF (one continuous
  SHA-256 over 2^N iterations) plus WebCrypto AES-CBC, and the classic three-key ZipCrypto stream
  for legacy zips. Nothing about the password is sent anywhere.
- **Thumbnails are made by the uploader, not the server.** Images get a centre cover-crop; a video
  is sampled at several positions and the frame kept is the one that is neither blown out nor
  black *and* has the strongest mean |Laplacian|, i.e. the most detail; PDFs render page one
  through self-hosted pdf.js; text files are typeset onto a white sheet. Output is always WebP
  480×360 under 100 KB — and the server re-checks both.
- **One reading stack, two doors.** The signed-in Drive and the public share page read the same
  nodes through different endpoints, so everything downstream of the listing — preview overlay,
  archive browser, streaming worker — is the same code on the same bytes. A docx, a slide deck or
  an encrypted 7z behaves for a link recipient exactly as it does for the owner.
- **The API returns codes, never prose.** A failure is `{"error": "e_bad_email"}`; the sentence is
  rendered by the reader's browser in the reader's language. One translation table serves the whole
  product in nine languages, and the API stays clean enough for any other client to use.
- **Built-in archive and Office readers.** CFMail implements its own ZIP, LZMA and Office readers. The client in `public/` uses ES modules. See [third-party notices](THIRD-PARTY-NOTICES.md) for the browser libraries shipped with it, including Web Awesome, Quill, pdf.js and postal-mime.

---

## Requirements

| Requirement | Details |
|---|---|
| **Cloudflare account** | Domains must use **Cloudflare DNS** (full zone). Email Routing does not work on partial/CNAME setups |
| **Workers plan** | The free plan runs everything except sending to outside recipients — see below |
| **Node.js** | 22 or later, as required by the `wrangler` version in `package-lock.json` |
| **Docker** | Only to rebuild the media codecs (`npm run libav`). A clone already has the built file, so installing and deploying need nothing here |

### Free plan vs paid

| Component | Workers Free | Notes |
|---|---|---|
| Receiving mail (Email Routing) | ✅ Free, unlimited | |
| Web client, API, D1, R2 | ✅ Generous free tier | D1 5 GB, R2 10 GB |
| Drive | ✅ Runs on the free tier | Shares the same R2 bucket, so the 10 GB is shared with mail storage |
| Meetings | ✅ Runs on the free tier | Realtime gives each account 1,000 GB of outgoing media a month, then $0.05/GB. Six people at 720p use about 6 GB an hour; thirty-two use about 60 |
| **Sending to outside recipients** | ❌ **Needs Workers Paid** | [Email Sending requires the paid plan](https://developers.cloudflare.com/email-service/platform/pricing/) for arbitrary recipients |

Internal mail and receiving work on the free plan. To send to the outside world you need **Workers Paid ($5/mo, 3,000 emails included)** — or plug in SES / Resend and stay free. **If you already pay for Cloudflare Workers, this adds no new subscription** — CFMail runs inside the plan you have. Rough cost for a small team starting fresh: **$5/month** plus R2 overage beyond 10 GB ($0.015/GB·month). Mail between mailboxes in the same deployment never touches a sending provider and is not billed.

---

## Quick start

Everything below is **shell commands** — type them in a terminal, one line at a time. They are written for bash/zsh (macOS, Linux, Git Bash, WSL) and work as-is in PowerShell too, except that Windows PowerShell 5.1 does not understand `&&` — run those two commands separately.

Replace `<your API token>` with your [Cloudflare API token](#api-token-permissions) and `example.com` with your domain. To enter the token at a prompt, omit `--token <your API token>`.

```bash
git clone https://github.com/jiapw/cfmail.git
cd cfmail
npm install --omit=dev
npm run deploy -- --token <your API token> --domain example.com --entry mail
```

`npm run deploy` creates the database and the storage bucket, writes your `wrangler.jsonc`, applies the migrations, publishes the Worker, turns on Email Routing for the domain and points its catch-all at CFMail. Then open `https://mail.example.com` and create the first admin account.

`--omit=dev` skips what only development needs (TypeScript, test tooling, the theme-palette source) — everything installing and deploying require, `wrangler` and the build of the browser bundles included, is a regular dependency. To work on the code, run plain `npm install` instead; either way the install ends by syncing `public/vendor/` and telling you what it did.

- **The token is not stored — unless you ask.** By default it is used for this one run and passed to `wrangler` through the child process's environment — not written to `wrangler.jsonc`, not to a dotfile, not to the log; closing the terminal is enough to be rid of it. (`CLOUDFLARE_API_TOKEN` in the environment works too, if you would rather not have it in your shell history.) When you type the token in interactively, the script offers — once it has validated — to save it to `.env.deploy.token` so the next run does not ask; the file is gitignored by name, stays on your machine, loses to `--token` and the environment variable, and deleting it undoes the choice.
- **Running it again is safe.** Every step checks the account first: an existing database or bucket is reused, never recreated; migrations only add. That is also how you upgrade — `git pull` and run the same command.
- **Adding a domain** is the same command with a different `--domain`; `--entry` is remembered, so you only pass it the first time.
- **Meetings and broadcasts** are set up by the same command, as far as the token allows: with **Account API Tokens · Edit** completely, without it after asking you how (see "When the deploy token cannot create tokens"). They are off on every domain until an administrator switches them on.
- **`--dry-run`** reports exactly what it would do and changes nothing.
- **In a terminal, the arguments are optional.** Plain `npm run deploy` asks for whatever is missing — the token, the domain and entry host on a first install — pauses for a yes before migrations and before publishing (`--yes` skips the pauses), and when something has to be fixed in the Cloudflare dashboard (a token permission, a domain not added yet, the Workers Paid plan for outward sending) it says exactly which switch, waits, and re-checks after you flip it. Outside a terminal it behaves exactly as before: arguments required, no pauses.

> **What are `npx` and `wrangler`?** `npx` ships with Node.js — it runs a command-line tool out of `node_modules` without installing anything globally. `wrangler` is Cloudflare's official CLI; it is a regular dependency of this project, so the install already put it there. `npm run deploy` drives it for you; the `npx wrangler …` commands further down are for the occasional thing you do by hand. There is nothing extra to install, and nothing to log into — the token you pass is what authenticates.

Where the token comes from: **Cloudflare Dashboard → My Profile → API Tokens → Create Token → Custom token**, with the permissions in the table below. An account-owned token (Manage Account → API Tokens) works just as well.

Adding more domains later, and upgrading, are the same command:

```bash
npm run deploy -- --token <token> --domain another.com   # reuses the original --entry prefix
git pull && npm install --omit=dev && npm run deploy -- --token <token>
```

### Where the entry subdomain is set

There is **one** source of truth: the `routes` array in `wrangler.jsonc`. Everything else follows from it.

```jsonc
"vars": {
  "APP_ORIGIN": "https://mail.example.com"      // used in invite and reset links
},
"routes": [
  { "pattern": "mail.example.com", "custom_domain": true },
  { "pattern": "mail.another.com", "custom_domain": true }
]
```

- You pick the prefix with `--entry` the first time. Every later run reads it back out of `routes`, so every domain gets the same one and you never pass it again.
- Deploying reconciles live custom domains against `routes`, so a domain missing from that array would be detached. `npm run deploy` protects you from doing that by accident: any host that is live but absent from the file is added back before publishing. Pass `--prune-domains` when detaching is what you actually mean — that is how a domain is taken offline.
- `APP_ORIGIN` is what invite and password-reset links point at; `npm run deploy` keeps it equal to the first entry, so it is not something you maintain by hand.
- The pattern must be `<subdomain>.<zone>`: the scripts derive the Cloudflare zone by dropping the leftmost label.

---

## API token permissions

Cloudflare Dashboard → **My Profile → API Tokens → Create Token → Custom token**. An account-owned token from **Manage Account → API Tokens** works too.

### The short way

Ticking a dozen boxes by hand is the most tedious part of an install, and it comes back every time a new feature needs another. So there is a shortcut: give the token **Account · Account API Tokens · Edit** (on a user-owned token: **User · API Tokens · Edit**) and nothing else has to be ticked. `npm run deploy` reads the token's own policy, **adds to the token whatever it finds missing** — naming each permission on the screen as it adds it — and carries on; when a later version needs one more, the next deploy adds that too. The same ability lets it make the narrow second token that broadcast meetings keep inside the Worker, so that one never has to be made by hand either.

> What this costs: a token that may edit tokens can give itself anything its owner could, so it is the key to the whole account and wants keeping like one — in `.env.deploy` on your own machine, never in CI logs or chat. Nothing it does is quiet: every permission it adds is printed, and the token's policy in the dashboard always shows the result. Prefer to grant each permission yourself? Leave this one off: the deploy then only *names* what is missing, waits while you add it, and checks again — the tables below are the full list.

### Required

| Scope | Permission | Access | Used for |
|---|---|---|---|
| Account | **Workers Scripts** | Edit | `wrangler deploy`, `wrangler secret put` |
| Account | **D1** | Edit | Create the database, run migrations |
| Account | **Workers R2 Storage** | Edit | Create the bucket, store raw messages |
| Zone | **Zone** | Read | Look up zone ids by domain name |
| Zone | **DNS** | Edit | Bind the entry custom domain, publish mail records |
| Zone | **Email Routing Rules** | Edit | Enable Email Routing, point catch-all at the Worker |
| Zone | **Email Sending** | Edit | Onboard the domain so it may send to outside recipients |
| Zone | **Workers Routes** | Edit | Attach custom domains to the Worker |

> Without **Email Sending**, everything else still works and the domain still receives mail — but it cannot send to the outside world, and the first thing to break is the verification code mailed to a new colleague's personal address. `npm run deploy` says so plainly when it hits that.

### Optional

| Scope | Permission | Access | Needed when |
|---|---|---|---|
| Account | **Turnstile Sites** | Edit | Running `scripts/setup-turnstile.mjs`. The dashboard calls it "Turnstile Sites" |
| Zone | **Zone WAF** | Edit | Running `scripts/push-ratelimit.mjs` |
| Account | **Calls** | Edit | Meetings. `npm run deploy` creates the Realtime SFU app and the TURN key that meetings need and stores them in the Worker. Newer dashboards list this permission as **Realtime** |

**When the deploy token cannot create tokens.** With **Account API Tokens · Edit** (see "The short way" above) the deploy sets meetings and broadcasts up by itself. Without it, and with something they need still missing, a deploy run in a terminal asks how to go on — before anything is created:

1. **A second token, just for meetings and broadcasts** — with **Account · Calls · Edit** (meetings: creates the Realtime app, used once) and **Account · Stream · Edit** (broadcasts: kept in the Worker), and nothing else; only the ones still missing are asked for. The deploy checks what the token can do and says so. In advance: `--meet-token <token>`.
2. **Switch them off on this deployment** — recorded in the configuration (`vars.MEETINGS`: `off`, or `no-live` to keep meetings without broadcasts) and read by the Worker, so the question is not asked again. In advance: `--meetings off` / `--meetings no-live`; `--meetings on` brings them back.
3. **Add Account API Tokens · Edit to the deploy token** — the deploy waits while you do it in the dashboard, checks, and then makes everything itself.

Outside a terminal nothing is asked: the three ways are printed with their flags, and whatever is missing stays off for that run. Mail, Drive and everything else install either way.

**Broadcast meetings** (a few speakers, any number of people watching) need two more things, and like the backup they are asked for separately because they end up *inside* the Worker:

| What | How | Why |
|---|---|---|
| A second API token for meetings and broadcasts: **Account · Stream · Edit**, plus **Account · Calls · Edit** only if it also has to create the meetings' Realtime app | Nothing, if the deploy token may edit tokens (see "The short way" above): the deploy makes it. Otherwise the deploy asks (see "When the deploy token cannot create tokens" above), or give it in advance with `npm run deploy -- --meet-token <token>` (formerly `--stream-token`), once | The Worker makes a Stream live input for each broadcast, signs the playback addresses, and deletes recordings nobody asked to keep. It is stored as a Worker secret, so it is deliberately **not** the deploy token, which can rewrite the whole deployment. The same run creates the Stream signing key and the key the compositor's entry ticket is signed with |
| The compositor image | Nothing, once `container-meet/published.json` exists: the published image is used by default, and a deployment still on an image the deploy itself put there moves to it. `npm run deploy -- --meet-image <ref>` points at another one (once; the configuration remembers it) | The audience watches one picture, composited in a container from `container-meet/` (GStreamer; no browser in it; the H.264 encoder is Cisco's OpenH264 binary, downloaded by the container when it starts). Without a published image there is no default: build it and push it somewhere Cloudflare can pull from — `npx wrangler containers build container-meet -t cfmail-meet:<tag> -p` puts it in your own account's registry. Licences: [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES.md#4-container-images--%E5%AE%B9%E5%99%A8%E9%95%9C%E5%83%8F) |

> Stream has to be enabled on the account (dashboard → Stream) and is billed by minutes stored and minutes watched. **Stream records every broadcast it lets people watch** — a live input with recording off serves no video at all — so a broadcast counts against the account's stored minutes while it runs; afterwards the recording is kept or deleted as the organiser chose. The container runs only while a meeting is on air.

> A brand-new Cloudflare account has never taken its `<name>.workers.dev` subdomain, and
> Cloudflare accepts no Worker at all until it does — the deploy would stop with *"You need a
> workers.dev subdomain in order to proceed"* (10063). `npm run deploy` now takes it for you,
> asking what to call it (the name is permanent and shared by everything else you later host on
> that account; nothing of CFMail is served from it — the mail client lives on your own domain).

> Set **Zone Resources to All zones**, or at least every domain you plan to connect — zone-level permissions are needed each time you add one. Permission changes take about a minute to apply; don't retry immediately.

---

## Deployment in detail

### 1. What `npm run deploy` does

In order, checking the account's current state before each step so that running it twice is the same as running it once:

| Step | Idempotent because |
|---|---|
| Verify the token and resolve the account | Read-only. Refuses to guess when the token can see several accounts — pass `--account` |
| Look for a Worker, database and bucket already named `cfmail` | Read-only. If they exist but this checkout has no `wrangler.jsonc`, it stops rather than publish over somebody else's deployment — `--adopt` says you mean it |
| Meetings and broadcasts: how they will be set up | Read-only unless you answer. A token with Account API Tokens · Edit is asked nothing; one without it, when something they need is missing, is asked to choose — a second token for them, switching them off (`vars.MEETINGS`), or adding that permission (see "When the deploy token cannot create tokens") |
| Create the D1 database and the R2 bucket | Only when missing; an existing one is reused, with its data |
| Write `wrangler.jsonc` | Generated from the template and your arguments. Fills `account_id`, `database_id`, `APP_ORIGIN`, appends the route, and adds the two containers — the backup and the broadcast compositor — pointing at their published public images (`container/published.json`, `container-meet/published.json`), so nothing is built |
| Keep live custom domains | Anything bound on the account but missing from `routes` is added back, so a fresh clone cannot detach domains it never knew about |
| Apply migrations | Migrations only add; `wrangler` runs just the ones not yet applied, and the script re-checks afterwards that none are left |
| Publish the Worker | Same code, same result |
| Meetings: the Realtime app and TURN key; broadcasts: the Stream token, its signing key, the compositor's ticket key | Each is made only when the Worker does not already hold it, and stored the moment it is received — they are handed out once. Skipped where meetings or broadcasts are switched off |
| Enable Email Routing, point catch-all at the Worker | Enabling is skipped when already on; the catch-all rule is a `PUT` |

`wrangler.jsonc` is **not** in the repository — it holds your account id, database id and domains, and `npm run deploy` generates it. Losing it costs nothing: the next run rebuilds it from the account.

### 2. Connect another domain

```bash
npm run deploy -- --token <token> --domain another.com
```

Same command, different `--domain`. It enables Email Routing (publishing MX/SPF), points the catch-all at the Worker, adds `<entry>.<domain>` to `routes` and republishes, which is what binds the custom domain.

> **Careful**: enabling Email Routing takes over that domain's MX records, and the catch-all rule is repointed at the Worker. If the domain already receives mail — forwarding to a personal address, say — that stops. Check the domain's existing Email Routing rules before connecting it.

If you use Turnstile, run `node scripts/setup-turnstile.mjs` again after connecting a domain: a widget only answers for the hostnames on its own allowlist, and a new entry host is not on it yet. The script syncs the list and leaves the sitekey alone, so no redeploy is needed.

### 3. Hardening

```bash
export CLOUDFLARE_API_TOKEN=<token>   # PowerShell: $env:CLOUDFLARE_API_TOKEN="<token>"
node scripts/setup-turnstile.mjs      # create the widget, wire up both halves
node scripts/push-ratelimit.mjs       # push edge rate-limit rules to every zone
npm run deploy -- --token $CLOUDFLARE_API_TOKEN
```

- **Turnstile** protects login, password reset and invite signup. The script handles both halves itself: the secret goes into the Worker via `wrangler secret` (never printed, never on disk) and the public sitekey is written into `wrangler.jsonc` under `vars` — nothing to copy by hand. **Both must be present for it to activate**, so to disable in a hurry, delete `TURNSTILE_SITEKEY` and redeploy.
- **Rate limiting**: 5 requests / 10 s per IP on the auth endpoints. The free plan allows one rule per zone with a fixed 10-second window; the script is written to that constraint.

---

## Day-to-day operation

### As an administrator

Open `https://<entry-subdomain>.<your-domain>/#/admin`.

| Tab | What it does |
|---|---|
| **Overview** | Per-domain mailbox counts, message counts, storage, last activity |
| **Domains & mailboxes** | Add domains, create mailboxes and aliases, grant access, set branding. Also **erase a mailbox's contents** or **delete a mailbox** outright |
| **Users** | All registered users, revoke sessions everywhere, delete accounts |
| **Invites** | Generate signup links. Pick the kind first — one person once, or a link a whole team registers through until it expires — then, for a single-use link, whether the mailbox name is pinned and who may use it |
| **Drive** | Turn the Drive on per domain, set the default quota, override it for one user |
| **Meetings** | Turn meetings on per domain; set how many people one may hold and the highest video resolution |
| **Unrouted** | Mail sent to addresses that don't exist. Remote images stripped before display |
| **Import** | Bring in `.eml` archives from an old provider |
| **Export** | Write mailboxes back out to a local folder as `.eml` |
| **Audit log** | Who did what, downloadable as CSV or JSONL |
| **Backup** | Switch the nightly backup on, pick the hour, download any archive, or sync them all into a local folder |

### As a user

Sign in with **either** the personal email used at signup **or** a company address you own — both share one password. Colleagues who have no address to sign up with do not need one: an administrator creates the mailbox with a login, and the company address itself is the account.

Beyond ordinary mail: full-text search, conversation threading, rich-text composing with client-side image resizing, per-user interface and body fonts, light/dark/auto, 9 interface languages.

Where the domain has the Drive enabled, the nav bar carries an entry to it — the two subsystems sit side by side rather than one inside the other, and either entry can be right-clicked to open in a new window. Your Drive space is your own across every domain you hold a mailbox in.

### Adding people

1. Admin console → **Invites** → generate a link
2. Send the link to your colleague
3. They set a password, confirm a code sent to their personal email, and they're in

---

## Backup

Off by default. Turn it on in the admin console under **Backup**, pick the hour, and once a day
the mail side of the deployment is packed into one file you can download and keep anywhere.

### What is in an archive

```
daily/2026-08-23.7z   One day this month. SQL dump of 22 tables and original messages with attachments
monthly/2026-07.7z    A completed month this year, with the same structure as a daily archive
yearly/2025.7z        A completed year, with the same structure
```

Every archive has the same shape inside -- `database.sql`, `manifest.json`, and `mail/` holding
the message files flat -- so any archive restores the same way. Mail is filed by the date each
message itself shows (the one on it in the mail interface), not by when its bytes arrived: an
import of ten years of mail files into ten years of archives, not into one giant file named after
an afternoon. Each message appears in exactly one archive. On the first of a month last month's
dailies are opened, tipped out flat and recompressed as one monthly; on 2 January the same fold
makes a year. All archives are written to R2's Infrequent Access storage class.

Imported mail never enters the archives on its own: it waits for the Backup tab's **catch-up**,
which shows what is in no archive yet -- imports, and mail from any days the automatic backup
missed -- and files it into the archives its own dates place it in, merging into existing
archives where they already exist.

The backup process deletes the source archives only after it successfully uploads the combined archive.

Days are cut at **UTC+0**, and a run backs up the day that has just ended. Not included:
Drive, the AI assistant, live sessions, and short-lived tokens -- restoring a login is not
restoring data.

### Where it runs

In a container, not in the Worker. A Worker has thirty seconds of CPU, 128 MB, and no LZMA; this
job compresses with 7-Zip and takes as long as it takes. The Worker starts the container, asks
once a minute how it is going, and stops it the moment it reports done -- a container still
running is a container still being charged for.

The container has no bindings, so it reaches Cloudflare on its own: R2 over the S3 API, D1 over
REST, both on one token. R2 derives its S3 credentials rather than issuing them -- the access key
is the token's id and the secret is the SHA-256 of its value -- so one token is enough.

### Turning it on

Give the deploy a backup token and it does the rest:

```sh
node scripts/deploy.mjs --token <deploy token> --backup-token <backup token>
```

**No Docker, no registry account, nothing to build.** The container image is published for
everybody at the reference in `container/published.json`, and Cloudflare pulls it itself — public
images need no credentials, and the pull happens on Cloudflare's machines, not yours.

That file also records the hash of `container/` as it was when the image was pushed. Change
anything in `container/` and the deploy says the published image no longer stands for what is in
your checkout — then carries on with it, because that is a message for whoever made the change
rather than a reason to stop an install. `--backup-image <ref>` points at an image you built and
published yourself. Nothing is ever built by the deploy.

Publishing that image is a maintainer's job, done when `container/` changes:

```sh
node scripts/publish-image.mjs --repo docker.io/<namespace>/cfmail-backup
```

The broadcast compositor (`container-meet/`) is published the same way, when it changes; the
command writes `container-meet/published.json`, and from then on a deploy uses that image unless
told otherwise (`--meet-image`):

```sh
node scripts/publish-image.mjs --image meet --repo docker.io/<namespace>/cfmail-meet
```

`--backup-token` is separate from `--token` on purpose: the deploy token lives only in the memory
of that one run, while the backup token stays in the Worker as a secret. Give the backup one only
**Account → D1 · Read** and **Account → Workers R2 Storage · Edit**; it needs nothing else.

Without the token, the console says so and the switch stays off. The container is written into
the configuration only once there is an image that really exists — one naming an image nobody
pushed fails the whole deploy, mail and all, with an error about a Worker version that has
nothing to do with the cause. The container, the binding and the migration are written together,
the moment there is something for them to point at.

Once the container is in the configuration, **`wrangler dev` wants an API token in the
environment** even when you are not working on the backup. `.env.deploy` is enough; local
development still needs no Docker.

### Restoring

```sh
node scripts/restore.mjs --token <token> --from daily/2026-08-23 --dry-run
```

It fetches the archive, opens it, puts the rows back, puts the message files back under the
storage keys they had, and rebuilds the search index. It never deletes: running it over a live
database repairs what is missing and leaves anything newer alone. Start with `--dry-run`.

Nothing about the archive requires that script, though. `database.sql` is a plain SQL dump and
`mail/` is just files, so any archiver and one wrangler command will do:

```sh
npx wrangler d1 execute cfmail --remote \
  --command "INSERT INTO messages_fts(messages_fts) VALUES('rebuild')"
```

The index is deliberately not in the backup: it is derived from `message_texts`, and D1 refuses to
export a database that contains a virtual table at all -- which is why the backup names its
twenty-two tables explicitly rather than asking for everything.

---

## Architecture

```
Sender's MTA ──MX──▶ Email Routing (catch-all) ──▶ Email Worker
                                                    ├─▶ R2 (raw .eml)
                                                    └─▶ D1 (metadata and full-text index)

Browser ◀──HTTPS──▶ Worker (static SPA + Hono API) ◀──▶ D1 / R2
                      ├─ Local recipient ──▶ Direct delivery within the account
                      └─ External recipient ──▶ outbox ──▶ cron ──▶ CF Email Sending / SES / Resend
```

- One Worker, three entry points: `fetch` (site + API), `email` (inbound), `scheduled` (every minute: send queue, parse retries, cleanup).
- Storage: one D1 database (accounts, permissions, message metadata, FTS5 index, Drive tree, audit log), one R2 bucket (raw MIME, attachments, uploads, Drive contents, font cache).
- No Queues — an outbox table plus Cron is simpler at this scale.
- **The Drive keeps its bytes in R2 and its shape in D1.** Contents live under one prefix per user, so a person's files stay together across every domain they hold a mailbox in; the folder tree, quotas, shares and trash are rows. Uploads go straight to R2 (multipart above 90 MB) and downloads are served with Range support, so the Worker never buffers a file.
- **IMAP-ready schema**: `folders` carry `uidvalidity`/`uidnext`, `messages` carry a per-folder monotonic `uid` and standard IMAP flags. Adding an IMAP gateway later needs no data migration.
- **The API returns error codes, never prose.** A failure is `{"error": "e_bad_email"}`, with an `args` array when the message has values in it. The browser renders the sentence in the reader's language. One translation table serves the whole product, and the API stays usable from any client.

### Error codes

```
src/errors.ts               HttpError(status, code, ...args) and E(code, ...args)
public/assets/i18n/*.js     e_* entries in all nine language dictionaries
```

Adding one: throw `new HttpError(400, 'e_your_code', value)`, then add `e_your_code` to all nine dictionaries. A code with no entry falls back to a generic line rather than leaking `e_your_code` to the user.

### Account model

```
users (sign up with an existing personal email) ──▶ grants (owner/member/readonly) ──▶ mailboxes ──▶ domains
```

- One user can hold several company mailboxes; one mailbox can be shared with several users.
- Login identifier is the signup email **or** a company address you own — one password either way.
- A mailbox can be given a login of its own, with no personal email involved: creating one with
  **Create a login too**, or **Reset password** on an existing one, makes an account whose name is
  the company address and hands you a generated password once. Resetting ends that account's open
  sessions. There is no self-service recovery for such an account — its own reset mail would be
  delivered to the mailbox it cannot open — so recovery is an administrator resetting it again.
- One global admin (created at setup) plus per-domain admins.

---

## Sending mail

`MAIL_PROVIDER` accepts `cf` / `ses` / `resend` / `dev` (`dev` never sends externally; internal delivery always works).

### Cloudflare Email Sending (default, public beta)

- Already wired via the `send_email` binding — no keys needed.
- Each sending domain must be onboarded once, which `npm run deploy` does for you (`wrangler email sending enable <domain>`); DKIM/SPF/DMARC and bounce records publish automatically. If the token lacks **Email Sending · Edit** it says so and you can click it instead: Dashboard → **Compute → Email Service → Email Sending → Onboard Domain**.
- Billing: 3,000 messages/month included with Workers Paid, then $0.35 per thousand.
- Limits: 5 MiB per message, 50 recipients per message.
- Beta caveat: no SLA. The outbox retries with exponential backoff and, on partial failure, re-sends only to the remaining recipients — never duplicates.

### Amazon SES (~$0.10 per thousand)

```bash
npx wrangler secret put AWS_ACCESS_KEY_ID
npx wrangler secret put AWS_SECRET_ACCESS_KEY
npx wrangler secret put AWS_REGION            # e.g. us-east-1
# set MAIL_PROVIDER to "ses" in wrangler.jsonc and redeploy
```

On the SES side: verify each sending domain (three Easy DKIM CNAMEs), configure a custom MAIL FROM subdomain for SPF alignment, and request production access. Start DMARC at `p=none`.

### Resend

```bash
npx wrangler secret put RESEND_API_KEY
# set MAIL_PROVIDER to "resend", verify your domains in Resend
```

Both are implemented in `src/send.ts`; switching is a config change.

---

## Migration and admin tools

- **Import** — point it at a folder of `.eml` files. Parsing happens entirely in the browser, so it costs no Worker CPU. Ships with [Export-Mailbox.ps1](public/tools/Export-Mailbox.ps1), a PowerShell script that pulls a Microsoft 365 mailbox through the Microsoft Graph API (read-only scopes, resumable, 9 languages).
- **Export** — writes selected mailboxes to a local folder as `<address>/<folder>/*.eml`. The server never builds an archive.
- **Audit log** — mailbox creation and deletion, erasure, export, session revocation, unrouted-mail viewing. Downloadable as CSV or JSONL.
- **Mailbox lifecycle** — erase a mailbox's contents, or delete it together with its owner account.

To import from the command line, run the following command.

```sh
node scripts/import-eml.mjs --dir <folder> --mailbox <address> --cookie "sid=..."
```

---

## Security and privacy

- Passwords: PBKDF2-SHA256, 100,000 iterations (the Workers ceiling). Sessions are random 32-byte tokens stored as SHA-256 hashes; cookies are `httpOnly` + `secure` + `SameSite=Lax`.
- Message bodies render in a sandboxed iframe with no script execution; untrusted senders additionally get a CSP that blocks every remote subresource, so remote images cannot phone home.
- Attachments use a strict inline whitelist — only raster images and PDF render in-browser, everything else downloads. SVG and HTML attachments are never served inline (that would be same-origin XSS).
- CSRF: `Origin` is checked fail-closed on every state-changing request.
- Drive previews inherit the same rule: HTML and MHTML render in a fully sandboxed frame with no scripts and no network, SVG is always an image, and a wrong guess at a file id returns 404 rather than 403 — a share link never reveals what exists behind it.
- Archive passwords are used in the tab and never sent: the key derivation and the cipher both run in the browser through WebCrypto.
- **IP collection is limited to submitted forms and explicitly tracked shares.** Tracked share history includes identity, IP and approximate location, stays in your D1 for 90 days, and is visible only to the share owner.
- Google Fonts are proxied **server-side** — the browser never contacts Google, so no visitor IP reaches them.

See [PRIVACY.md](PRIVACY.md) for exactly what data lives where and what can leave your account.

---

## Known limits

- Inbound messages cap at 25 MB (an Email Routing limit); larger mail bounces.
- Outbound caps at 3.6 MB — derived from Cloudflare's 5 MiB hard limit and base64's ~1.37× expansion. Over-sized mail fails to send but still saves as a draft.
- Webmail only. No IMAP/POP/SMTP client access yet — the schema is already built for it and support is planned.
- Trash and spam self-purge after 30 days; temporary uploads after 48 hours. **Regular mail is never auto-deleted** — an admin has to do it explicitly.
- CJK search uses LIKE, Latin search uses FTS5. Drive search matches file and folder names, not their contents.
- The export tool needs the File System Access API — Chrome or Edge only.
- Drive: single-shot upload caps at 90 MB, larger files go multipart in 32 MB parts. Trash self-purges after 30 days and counts against quota until it does — emptying it releases the space immediately.
- Archives are read-only, and thumbnail-less inside. zip is fully supported including nesting and ZipCrypto; 7z covers Copy, LZMA1, LZMA2 and AES-256 with the delta and x86 filters, while PPMd, bzip2 and BCJ2 report a clean "unsupported". rar is not read.
- Previews are renderers, not the original applications: a docx keeps its text, tables and pictures but not Word's pagination (the file has no notion of pages); a pptx is drawn from its shape tree; a workbook shows values and basic formats, capped at 800 rows per sheet with a note when it is cut. SVG is always rendered as an image, never inlined.

---

## Browser support

Desktop **Chrome, Edge, Firefox and Safari**; tablets running **iPadOS or Android**; and phones,
which get a layout of their own rather than a squeezed desktop. Every browser on iOS and iPadOS
is the system WebKit whatever its name says, so an iPad is tested once and that covers Safari,
Chrome, Edge and Firefox there.

### The phone layout

A phone is a phone in both orientations — landscape is not mistaken for a small desktop. The
sidebars become drawers with a scrim; context menus rise from the foot of the screen as
thumb-height action sheets; a tap opens what a double-click used to; the top bar slides away as
you scroll down and back as you scroll up. Pictures open album-style — full screen, neighbours
riding along with the drag, preloaded a pair ahead. Saving goes through the system share sheet
("Save Image" / "Save to Files"), with a spinner while the bytes fetch and a toast when the
sheet reports done; where the sheet is unavailable the plain download remains. The first screen
costs 264 KB where it used to cost 974: dictionaries load one language at a time, and the
composer and the admin console load when reached for. Navigation replaces only the content pane
— the chrome is built once and stands still.

### What is not everywhere

Two capabilities are missing on some platforms, and the interface says which is which rather
than leaving a button that does nothing:

- **Writing into a folder you choose** (File System Access) exists only in desktop Chromium.
  Exporting mailboxes, backup sync and the Gmail import say so and name a browser that can;
  downloading several files falls back to one download each. Importing `.eml` works everywhere:
  it takes a multi-select of files, so a tablet or phone can feed it too.
- **Rebuilding a media stream in the browser** (MediaSource) is absent on iPhone — iPad has it.
  An `.mkv` or a `.wma` there says the stream cannot be rebuilt and suggests downloading for a
  local player, rather than spinning; formats the browser opens by itself are unaffected.

Anything that had a substitute is substituted silently. The archive cache falls back to decoding
per request where the browser cannot write to its private storage. Thumbnails are encoded down a
format ladder — WebP where the canvas can encode it, JPEG where it cannot (Safari never learned
WebP), AVIF ready the day a canvas learns it — and the server accepts whichever arrives by its
magic bytes. Actions a mouse reaches by hovering or right-clicking are reachable on a touch
screen too: every row carries a menu button, and the Drive has a select mode that makes a tap
add to the selection.

---

## Interface and themes

- Components are Web Awesome v3.11 (Web Components), self-hosted in `public/vendor/wa/` and synced by `scripts/sync-vendor.mjs`. Icons are a hand-built set in `public/assets/icons.js` — no Font Awesome icon assets are involved.
- Themes: `node scripts/build-themes.mjs` generates 30 light/dark pairs from `@radix-ui/colors`.
- Domain admins pick a theme per domain; users pick light/dark/auto and their own interface and body fonts.
- `public/assets/i18n.js` loads the active language from `public/assets/i18n/`. Keep all nine dictionaries in sync.

---

## Versioning and release

`major.feature.fix`. The current version lives in `src/version.ts` and shows up in the account menu and settings page. Bump it before each deploy.

**Release checklist**

Run `npm install` to include the development dependencies. If you changed the themes, regenerate them with `node scripts/build-themes.mjs`. Run `npm run typecheck`, then `npm run deploy -- --token <token>`. Deployment applies new migrations first. It stops before publishing if a migration fails or the source fingerprint in `themes.css` is out of date.

---

## Layout

```
migrations/                    # D1 schema, applied in order
src/
  index.ts                     # fetch / email / scheduled entry points
  api.ts                       # application API (Hono)
  drive.ts                     # Drive API: tree, quotas, uploads, shares
  forms.ts                     # forms and submissions
  meet.ts                      # meeting management
  track.ts                     # share visit history
  backup.ts                    # backup scheduling
  admin.ts                     # admin API: stats, members, invites, export, audit
  auth.ts                      # sessions, PBKDF2 passwords, CSRF
  audit.ts                     # admin action audit trail
  errors.ts                    # error codes + HttpError
  parse.ts                     # inbound parsing and storage
  send.ts                      # send pipeline + CF/SES/Resend/dev
  mime.ts                      # outbound MIME building
  fonts.ts                     # server-side Google Fonts proxy
  chat/                        # experimental chat agent (Durable Object)
public/                        # Gmail-style SPA, no bundler
  assets/mail.js               # mail client
  assets/forms/                # form editor and response pages
  assets/meet/                 # meetings and broadcasts
  assets/drive/                # the Drive client: previews, thumbnails, archive readers
    preview.js doc.js pptx.js sheet.js thumb.js    # renderers
    rzip.js r7z.js lzma.js arcrypto.js arc.js      # ranged zip/7z, LZMA, decryption
    arc-sw.js lazypage.js fsrc.js pub.js           # streaming worker, page scheduler, byte source, share page
  vendor/                      # third-party browser libraries
  tools/Export-Mailbox.ps1     # Microsoft 365 mailbox exporter
scripts/
  sync-vendor.mjs              # sync public/vendor/ after install and verify libav and theme builds
  deploy.mjs                   # install and upgrade: resources, config, migrations, publish, mail routing
  wrangler-config.mjs          # reads wrangler.jsonc, feeds domains/zones to other scripts
  setup-turnstile.mjs          # create the Turnstile widget
  push-ratelimit.mjs           # push edge rate-limit rules
  build-themes.mjs             # generate themes
  import-eml.mjs               # command-line import
  restore.mjs                  # restore a mail backup
container/                     # mail backup container
container-meet/                # broadcast compositor
```

---

## License

MIT — see [LICENSE](LICENSE). Third-party components and their notices are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

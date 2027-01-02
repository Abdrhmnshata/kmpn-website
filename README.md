# KMPN Agency Website

Arabic (RTL) marketing site for KMPN, built from the Claude Design handoff in
`../Altawheed Elnour Rebranding (2)/design_handoff_kmpn_website/`.

Next.js 15 (App Router) · TypeScript · Tailwind v4 · Supabase · Vercel.

## Pages

| Route | Design source |
| --- | --- |
| `/` | `Kmpn Home.dc.html` |
| `/services` | `Kmpn Services.dc.html` |
| `/company` | `Kmpn Company.dc.html` |
| `/values` | `Kmpn Values.dc.html` |
| `/contact` | `Kmpn Contact.dc.html` |
| `/success-stories` | `Success Stories.dc.html` |
| `/success-stories/tawheed` | `Tawheed Case Study v3.dc.html` |
| `/success-stories/gilnarosa` | The KMPN case-study page (`D:ClaudeGRcase-study`), converted by its `to-site.js`: `body.html` + `gilnarosa.css` scoped under `.gr-case`, fonts in `public/assets/gilnarosa/fonts/` |
| `/portfolio` (أعمالنا) and `/portfolio/studio`, `/portfolio/studio/[slug]`, `/portfolio/commerce`, `/portfolio/digital` | No design file; built on the site's tokens, data from Notion (see below) |

## Local development

```bash
npm install
npm run dev
```

Do not run `npm run build` while `npm run dev` is running — both write to
`.next` and the dev server will start throwing `ENOENT` on its manifest.

## Design tokens

`app/globals.css` holds the `[data-tw="light"]` / `[data-tw="dark"]` variable
blocks copied from the design files. Theme is stored in `localStorage` under
`tw-theme` and applied to `<html data-tw>` by a bootstrap script in
`app/layout.tsx`, so there is no flash on load.

Breakpoints mirror the design's JS flags: `900px` for the header nav, `640px`
for the `narrow` layout switch.

## Content

Page copy lives in `lib/content.ts`, the case study's numbers in
`lib/tawheed.ts`, and the success stories in `lib/stories.ts`.

Client logos, icons and the large artwork are still served from the KMPN
LightFunnels CDN exactly as the design referenced them; `next.config.ts`
allow-lists that host. Everything under `public/assets/` came from the
handoff's `assets/` folder.

## Company film

The first screen of `/company` is the founder's film (`components/company/FilmHero.tsx`).
Its files are in `public/assets/story/`: a landscape cut, a portrait cut for
phones, and a still and a silent loop for each. Browsers keep them for a year
(`next.config.ts`), so a new cut goes in under a new name (`-v2`), never over
the old one. Chapter times are in the component.

## Team (company page)

People are in `TEAM` in `app/company/page.tsx`, in four groups by what they do;
the order there is the order on the page. Photos are square, black and white, on
the dark studio backdrop, with the faces at one size: 264 px webp in
`public/assets/team/`. Without a `linkedin` the person shows no button.

## Portfolio (Notion)

`/portfolio` (أعمالنا) is the work of Kampaign's three verticals, with a
page each. Every vertical reads its own database under the Notion page
**Kampaign Portfolio**:

| Vertical | Route | Notion database | Shown |
| --- | --- | --- | --- |
| كامبين استوديو | `/portfolio/studio`, `/portfolio/studio/<slug>` | KMPN Studio - Branding Case Studies - [Public] | *Status* = Done & Delivered, with a cover |
| كامبين كومرس | `/portfolio/commerce` | none: kept by hand in `lib/portfolio.json` | The stores shown on commerce.kmpn.agency/portfolio, with the same order, status and industry |
| كامبين ديجيتال | `/portfolio/digital` | Digital Transformation Case Studies | *Company Status* ≠ Closed |

Studio projects are a cover plus *Type*, *Market* / *Date*, *Behance Link*,
*Brand Book* and *Logo concept (anatomy)*; *Behance Publish Status* is about
Behance only and does not affect the site. Stores link to the live store;
digital cases show *Solution*, *Industry*, *Market*, *Performance*,
*Monthly record*, *ROI* and *Services*, with the page icon as the logo.
Arabic labels for Notion's options live in `lib/portfolio.ts`.

`scripts/sync-portfolio.mjs` writes `lib/portfolio.json` and the images in
`public/portfolio/<vertical>/`. Notion's file links expire within the hour,
so images are copied and converted to WebP.

**Updates are manual, by agreement.** The build never talks to Notion; the
site shows whatever is committed. To update "أعمالنا", with `NOTION_TOKEN`
in `.env.local`:

```bash
npm run sync:portfolio
```

It prints what each vertical gained or lost. Review that and the git diff,
then commit and deploy once the change is approved. Do not add
`NOTION_TOKEN` to Vercel; nothing there uses it.

The token's integration must be connected to the **Kampaign Portfolio** page
(••• → Connections). Order: studio keeps the order in `lib/portfolio.json`
with new projects on top, digital follows the *Priority* column. The sync
leaves the stores and their images as they are.

## Supabase

Apply `supabase/migrations/0001_init.sql` then `supabase/seed.sql` in the
Supabase SQL editor. Tables: `success_stories`, `team_members`,
`contact_leads`. RLS lets anon read published rows and insert leads only.

Set in `.env.local` (and in Vercel's project settings):

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

Without them the site still works: `/success-stories` renders the seed list
and the contact form tells visitors to email instead.

The live list comes from the `success_stories` table, not from `SEED_STORIES`. A new story needs its row there too: run its file from `supabase/stories/` (e.g. `gilnarosa.sql`) once in the SQL editor, and add the same entry to `SEED_STORIES` and `seed.sql`.

## Client portal (بوابة العملاء)

`/signup`, `/login` (password or a one-time code by email),
`/forgot-password`, and behind them `/portal`: اللوحة, المشاريع, الفواتير,
الدعم الفني, حسابي.

- **Accounts** are Supabase Auth users (same project as above; name,
  company and phone sit in `user_metadata`, no extra tables). Sessions are
  cookies via `@supabase/ssr`; `middleware.ts` refreshes them and guards
  `/portal`, and only runs on the portal and auth routes so the marketing
  pages stay static.
- **Data** comes live from Notion (`lib/portal/notion.ts`), with its own
  token `NOTION_PORTAL_TOKEN` (see `.env.example`):
  - a client sees a row of *KC - Master Customers* when their **confirmed**
    email is in its *Portal Emails* field; its *Active Projects* are the
    projects shown;
  - invoices: *Portal - Invoices* rows related to that customer, except
    *Draft*;
  - tickets: *Portal - Support Tickets*, matched on email; the support form
    creates a row with status *New*. The team answers in *Reply*.
  - deliverables (التسليمات): a tab per kind a client received — ad reports
    and the content library when it has them, then what
    `lib/portal/client-deliveries.ts` lists for it (a timeline read from a
    Notion database, ready files, a landing page, a blog…), then the Notion
    rows of the type *Guidelines* and of the type *Sheets*. Pages and files
    the team made are served by `/api/delivery` from the *Files* of their
    row in *Client Deliverables* (a PDF, a single `.html`, or a site as a
    `.zip` with `index.html` at the top), so replacing the file there updates
    the portal; private links sit in `DELIVERY_URL_…` (see `.env.example`).
    Each deliverable takes
    comments: *Portal - Support Tickets* rows titled «تعليق على «…»», kept
    out of الدعم الفني; the team answers in *Reply*.
  - the content library's pictures (`lib/portal/library-media.ts`): the row's
    *Thumbnails* or *Cover*, then its Drive files and folders, which only show
    when they are already open to anyone with the link. The portal never
    changes who can open a file: a private one needs its picture in
    *Thumbnails*.
  *Portal - Invoices* lives on the Notion page *Client Portal - بوابة
  العملاء*, private to the agency director (invoices and amounts), which
  also explains the workflow. *Portal - Support Tickets* sits on *Operation
  Master Page* in Account Management so the team can answer.
- The public header shows "دخول العملاء", or "أهلاً، …" from the `kp_name`
  cookie the middleware sets — no Supabase SDK on the public pages.

**Preview an account (معاينة)**, `/admin/as/<account>`, from the button on each
row of `/admin/signups`: the director sees that person's own pages, read-only,
whoever they are (client, partner, team, or linked to nothing yet). Someone with
more than one page gets a link to each. Opening it is not logged as a visit.

**The doors (الأبواب)**, `/portal` for an account linked to nothing yet: it
chooses client, partner or new project (or asks for a team account), and waits
there for the director's answer. `lib/portal/home.ts` decides who sees them.

- The request is kept in the account's `app_metadata.kmpn_request`, written
  only with the service-role key, so there is no table to create. It opens
  nothing by itself: linking the account to a client or a partner, or marking it
  as team, does. The person is then told once and enters their own page.
- The director answers from `/admin/signups` (filter «طلبات جديدة»): approve,
  or decline with a note the person sees on the door and can answer by sending
  again. `/admin` counts the requests waiting. No email is sent about them.
- A new project is also saved in `contact_leads`, with the source
  `portal-project`.
- An unconfirmed address sees only "confirm your email", with a resend button.

**Activity log (سجل النشاط)**, `/admin/activity` for the director and
`/team/activity` for the account managers: which clients opened their portal, first and
last time, every visit, the device and the city.

- `components/portal/VisitPing.tsx` sits in the client's own layout and tells
  `/api/portal/visit` about each page; that writes the `portal_visits` table
  with the service-role key. Pages opened within 30 minutes on one device are
  one visit. The director, accounts marked as team and every `@kmpn.agency`
  address are left out (`isKmpnAccount`), and so is "view as client".
- The city and country come from Vercel's request headers, so they are
  approximate, and empty under `next dev`. The IP address is not stored.
- Needs `supabase/migrations/0002_portal_visits.sql` run once in the SQL
  editor, and `SUPABASE_SERVICE_ROLE_KEY` (set on Production only, so preview
  deployments neither log nor show anything). It also copies the
  entries Supabase knows of from before the log (email confirmation, open
  sessions, latest sign-in); those have no device or place.

Supabase settings the portal relies on (Authentication in the dashboard):
email sign-ups on and *Confirm email* required; **URL Configuration** with
Site URL `https://kmpn.agency` and redirect URLs for `https://kmpn.agency/**`,
`http://localhost:3000/**` and `https://*-abdrhmnshatas-projects.vercel.app/**`
(all set on 2026-11-17).

Emails go through **Resend** SMTP (`smtp.resend.com:465`, user `resend`,
sender `KMPN Sign in <noreply@kmpn.agency>`; kmpn.agency is verified in
Resend with DNS records in GoDaddy). The templates load the Arabic logo from
`https://kmpn.agency/assets/email/kmpn-logo-ar.png` (`public/assets/email/`;
email clients do not render SVG), so it only shows once that file is live. Supabase only allows editing templates with custom
SMTP. The Arabic templates are versioned in `supabase/templates/`
(confirm sign-up, magic link / OTP, reset password) and pasted into the
dashboard; their links use `{{ .RedirectTo }}&token_hash=…&type=…` so they
sign in from any browser, and the magic-link one carries `{{ .Token }}` for
the code login. Edit the file first, then paste it into Supabase.

## KMPN's team (/team)

Two marks on an account, both in Supabase's `app_metadata`, given by the
director on `/admin/signups`. `kmpn_team` puts it on the team (`requireTeam`,
`lib/admin/auth.ts`) and opens no client's data. `kmpn_clients` beside it, for
the account managers, opens every client's portal, the activity log and
«تم الاستلام» (`requireClients`). It is off for everyone until given. The rest
of the team finds a «قريبًا» page on `/team`.

## Partner portal and Pipedrive

`/partner` reads and writes Notion (`lib/partners/notion.ts`). With
`PIPEDRIVE_API_TOKEN` set, a client a partner refers there also becomes a deal in
Pipedrive (KMPN Commerce, Qualified, titled «client (via partner)»), labelled *Referral*
(also its source channel, once Data fields > Source channel has that option), with the partner in the deal's *Partner* field, a note, the client and phone as its contact and the company as its
organization, and tied to its Notion row by the deal's `channel_id`. From then on
*Partner Status* follows the deal: when the partner's or the director's page is opened
(within about two minutes), and with the hourly run. The stages and their statuses are
in `STATUS` (`lib/partners/pipedrive.ts`); a lost deal is «غير مناسب». Each partner whose
portal is on also gets one card in the *Partners* pipeline, at Active, when they open the
portal or with the hourly run; a card already there is left alone. Referrals KMPN adds or sends
itself stay in Notion only, and values, commissions and emails never go to Pipedrive.

## KMPN Performance's report in the portal

«التسليمات» ← «تقارير الإعلانات» ← **تقرير الأداء** is KMPN Performance's
dashboard (its own app and private repository) shown in place, creatives
included. It is one page: its tabs, dates and details change where they are.

- **Who sees whose figures.** The portal signs a two-minute pass for one client
  (`lib/performance/pass.ts`) after checking who asks
  (`/api/performance/pass`). The dashboard checks it with the public key at
  `/api/performance/key` and answers with that client's figures only, whatever
  the address says. No password or shared secret is set up by hand.
- **Turning it on.** A client has it when `performance` is set on its entry in
  `lib/reports/clients.ts`. With `live: false` only the director and the team
  who open the clients' portals see it. The tab also stays hidden while the
  dashboard does not answer for that client.
- **What the client sees** (which pages, live or after review) is set in the
  dashboard's own settings, per client.

## KMPN's own solutions (حلول كامبين)

`/team/solutions`: a tab for each solution, with the open one under it. A
person on KMPN's team sees only the solutions the director gave them, and a
404 for the others (`requireSolution`, `lib/solutions/team.ts`); clients get a
404. A new solution becomes a tab in `TABS`, `INSIDE` and, if clients may have
it, `CLIENT_PAGE` (`lib/solutions/registry.ts`).

«الإدارة», the director's tab, says who on the team sees what
(`solution_team`, `supabase/migrations/0007_solution_team.sql`), shares
solutions with clients (below), and lists everything in the Notion database
*KMPN Tech Solutions* (AI Hub), read with `NOTION_PORTAL_TOKEN`: the **KMPN
Portal** integration must be connected to it. That database's *Portal* tag
turns a solution on: only *Active* ones show to the team and to clients.

**Creative reporting**, `/team/solutions/creative-reporting`: how each ad
creative performs, per ad account.

- **Data** comes from Meta's Marketing API into Supabase, one row per ad per
  day (`lib/creative/sync.ts`): by itself every hour (`vercel.json`; some
  time within the hour on the Hobby plan), or with «حدّث دلوقتي». The last 9 days
  are read again each time, because Meta adds purchases to past days. Today's
  hours show under «النهارده», and in the ad summary on the client's home
  (`lib/reports/month-to-date.ts`), which runs up to now and compares ended days
  only; every other period ends with the last whole day. That home also asks for
  a new read when the numbers are half an hour old, as long as someone is looking
  at it (`components/report/AdsRefresh.tsx`, `app/api/portal/ads-refresh`). Covers are copied to the private
  `creative-media` bucket; videos play from Meta. Meta's link to a file is kept
  for a few hours (`lib/creative/video.ts`), because Meta answers the whole app
  about 200 such questions an hour; each run also asks for a few videos' lengths.
- **Ads that show the same video, image or catalog are one creative.** Only
  sales campaigns count, unless «اعرض كل الحملات» is on.
- **The ready-made reports** on the team's page (أحسن الكرييتيفز، أحسن هوكس،
  الترتيب…) are presets over the period's ads: grouping, filters, order, metrics,
  1–100 scores. Their rules are in `lib/creative/explore.ts` and run in the
  browser; the screens are in `components/creative/explore`. The client's page
  keeps the simple board and is never sent this data. Product, angle and visual
  tags are read from the ads' names (`lib/creative/tags.ts`); landing pages need
  `supabase/migrations/0011_ad_landing.sql` and fill in over the next syncs.
- **Verdicts** (كسبان، زوّد ميزانيته، بيتعب، راجعه…) are fixed rules in
  `lib/creative/verdict.ts`, against the account's target and floor ROAS.
- **Setup**, once: run `supabase/migrations/0005_creative_reporting.sql`; set
  `META_ACCESS_TOKEN` and `CRON_SECRET` on Vercel (Production). Then the
  director adds each ad account on the page. Account ids live in the database,
  not here: this repository is public.
- **Locally**, without the service-role key, it uses files in `.data/creative`
  (git-ignored); `/preview/solutions` shows the pages without sign-in, under
  `next dev` only.
- **The client's own report** in «التسليمات», and the ad summary on their home,
  are the same numbers without the verdicts (`lib/reports/creative.ts`), for a
  client with `creatives` in `lib/reports/clients.ts`.

**Fawry codes (أكواد فوري; «شحن الإعلانات» to clients)**, `/team/solutions/fawry`: the team adds a code
made on Meta, the client sees it at once as unpaid (`/portal/tools/fawry`),
copies it, pays it and marks it «تم الدفع», and the team sees who paid it and
when. The codes are in `fw_codes` (`supabase/migrations/0008_fawry_codes.sql`,
to be run before this is deployed); `fw_log` keeps every change and who made it.
The ad account's balance on Meta is shown to the team above them (the same
`META_ACCESS_TOKEN`, which here needs to manage the ad account: Meta gives the
balance to nobody else). While a card is the main payment method Meta does not
tell it: the team writes the «Funds» it reads in Ads Manager once, and the portal
adds every top-up and takes off every charge in the account's activity log since
(`movementsSince`). What the ads spent and Meta has not charged yet is shown next
to it, and the safe balance is checked against what stays after it. Each account is a row in `fw_accounts` (added in
Supabase). Locally, without the service-role key, `/preview/solutions/fawry`
has both sides over `.data/fawry.json` (`?as=client` for the client's).

On the client's own Slack (`lib/fawry/alerts.ts`): every new code, with its number and amount,
and a warning when an account's balance on Meta is under its safe balance,
checked with the hourly read and said again once a day while it stays low. Both go to the
channel of that client's incoming webhook, `SLACK_FAWRY_WEBHOOK_<SLUG>` (Vercel,
Production); an account without one is told nothing. The warning also needs
`supabase/migrations/0009_notifications.sql`.

The safe balance is a number per account that the team sets on the account's
page (`fw_accounts.safe_balance`, `supabase/migrations/0010_safe_balance.sql`,
to be run before this is deployed); with none there is no warning. The client
sees the balance above their codes, in red under it.

**The client's bell** (`components/portal/Bell.tsx`, `lib/portal/notices.ts`):
codes to pay, resources wanted, unpaid invoices, meetings of the next two
weeks, and the last 30 days' deliverables and ticket replies, worked out from
what the account may already see. Which ones it saw is in `portal_seen` (the
same migration); without the table the list shows with no count.

**Sharing with clients** is the director's: in «الإدارة», each solution can
be given to chosen clients (`solution_shares`, from
`supabase/migrations/0006_shared_solutions.sql`), and nothing is until then. It
shows in their portal (`/portal/tools`, or straight to the solution when it is
the only one), read only (except that a
client marks their own Fawry codes paid, and can undo it for 15 minutes), with the data
of the ad accounts tied to that client (`customer_id`) and nothing of KMPN's
own (verdicts, campaign names). Taking the *Portal* tag off in
Notion hides it from them within five minutes. A solution can
also be given to one account, team or client, in its row on `/admin/signups`:
that is how an account that sees only part of its client's portal gets one
(`lib/solutions/shares.ts`).

## Deploy

Push to GitHub, import the repo in Vercel, set the two env vars above, deploy.
Root directory is `kmpn-web` if the repo contains the whole working folder.

## Known gaps (from the handoff's "Open items")

- Ottroja card content is placeholder.
- The 6M EGP/month hero figure is unverified (Shopify peak was 3.14M, Jan 2026).
- No GA4 / Meta Pixel yet.
- Only Tawheed and Gilnarosa have a detail page; the rest show «قريباً».

# Vintify

Upload photos of a piece of clothing. Vintify identifies it, prices it from comparable listings, cleans up the photos, and writes a ready-to-paste listing for Vinted, eBay and Depop. A central inventory stops you selling the same item twice.

## Run it

```bash
npm install
cp .env.example .env.local   # add your keys (optional: it runs in demo mode without them)
# Sign up at /signup. Set VINTIFY_ADMIN_EMAIL to your email to get the owner account.
npm run dev                  # http://localhost:3000
```

Keys:
- **Claude API** (`ANTHROPIC_API_KEY`): identification and listing writing. Get one at console.anthropic.com.
- **eBay** (`EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`): live price comparables. Create a free app at developer.ebay.com → My Keys (production keyset).

Without keys every step still works with placeholder data, and the header shows "demo".

## Architecture

| Layer | Choice | Why |
|---|---|---|
| App | Next.js 15 (App Router) + TypeScript + Tailwind | One codebase for UI and API routes; easy to deploy (Vercel, Fly, any Node host) |
| Data | SQLite (better-sqlite3), photos on disk in `data/` | Zero setup for one seller. Swap to Postgres + S3 when adding accounts |
| Vision + writing | Claude (`claude-sonnet-5-6` reads photos and writes listings) with structured outputs | Reads labels, sizes and flaws from photos; returns typed JSON |
| Photos | sharp | Fast local processing, no third-party upload |
| Pricing | eBay Browse API (official) | Only major platform with a public search API |

```
src/lib/ai.ts         identifyItem(), writeListings()  (+ demo fallbacks)
src/lib/pricing.ts    eBay comparables, outlier removal, condition-adjusted price bands
src/lib/enhance.ts    white balance, contrast, sharpen, 1600px square canvas
src/lib/platforms.ts  per-platform title/description limits, tone, fees, sell/search URLs
src/lib/items.ts      inventory + double-sell protection (sold on one → others flagged "needs delist")
src/lib/deals.ts      deal finder: watches, eBay scans, misspelling search, profit scoring
src/lib/notify.ts     notifications (deduplicated)
src/lib/jobs.ts       scheduled jobs: deal scans + stale listing checks
src/app/api/...       REST routes used by the UI
```

## What the MVP does (steps 1 to 4 of the spec)

1. **Upload** up to 12 photos (drag and drop; iPhone HEIC photos are converted to JPG on the server with libheif, `src/lib/photo.ts`).
2. **Identify**: brand, item, model, size (only if a label is visible), colour, material, condition, every visible flaw, and a search query.
3. **Price**: eBay comparables with outliers removed, adjusted for condition and for asking-vs-sold gap. Quick-sale, suggested and max prices, net after estimated fees, and one-click searches on Vinted, eBay and Depop.
4. **Photos**: enhanced copies next to the originals. Colour corrections are capped so the item's real colour and flaws stay honest.
5. **Listings**: title, description, hashtags and form fields per platform, with hard limits enforced (eBay 80-char titles, Depop 1000-char descriptions…). Copy buttons and a link to each sell page.
6. **Inventory**: mark an item listed / sold / removed on each platform. Selling it anywhere flags every other live listing in red and blocks listing it again.

## Live search (computers)

The Search page (`/search`) searches **eBay from the server** and brings back **Vinted results from a page the user opens**, through their own extension. Results show on one screen with photo, price (plus postage or Vinted's buyer fee), site, a deal score and estimated profit against what the search resells for on eBay. Filter by site, sort by best deal, cheapest or newest, and set a max price. Each result has **View** (opens the listing), **Fakeometer** (checks its photos; uses one check from the allowance) and **Save**.

- **eBay**: official Browse API, using `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET` (Production keyset; quotes and stray spaces are ignored). If eBay refuses, the Search page says why: wrong or Sandbox keys, a Production keyset switched off until Marketplace account deletion notifications are set up, or no Browse API access.
- **Vinted**: it blocks searches from servers (403), so without the extension the Search page shows how to install it and a **Search on Vinted** button, and mixes in any Vinted listings the user's own browser extension has already found for a matching search (auto-search or Score deals). `SEARCH_VINTED_DEPOP=on` makes the server try them anyway (Vinted's `svc-catalogue` JSON, Depop's search page), best effort.
- **Depop is for selling only**: it isn't searched for deals, live or by auto-search. Listing help, filling its sell form and syncing its sales all stay.
- **Search Vinted** (extension 1.7+): the button on the Search page is an ordinary link, so the user's own click opens the search on Vinted in a new tab. The page first tells the extension which search to expect (`src/lib/extension-bridge.ts` ↔ `extension/bridge.js`). The extension reads the first page of results once, sends the listings back to that Vintify tab, returns the user to it and closes the Vinted tab. One page per press, only within a minute of it, and never a page the extension opened itself. `/api/market-search/vinted` only scores the listings and counts them as the same search as eBay's towards the Free limit; the server never contacts Vinted. If Vinted shows a "prove you're a person" check, it stops, stays on Vinted and says so. Vinted sees the user's own browser and account, and its terms prohibit automated tools, so reading the page still carries some risk. This replaced instant search (1.4 to 1.6), which opened Vinted in a background tab.
- **Phones focus on selling**: live search is hidden there (`src/lib/phone.ts`) and the Search page looks through your own items. The Fakeometer, Deals and saved-search alerts still work. Set `PHONE_LIVE_SEARCH=on` to show live search on phones again.
- **On every result**: **Worth it** out of 10 (the deal score, lowered for fake risk or no profit), the **expected profit** after fees and postage, and a free **quick fake-risk guess** (Low / Medium / High) from the price compared with resale value, often-faked brands and words like "inspired" or "1:1". Tapping it runs the real Fakeometer on the photos (uses one check).
- Results are cached for 5 minutes and each user can run 12 searches a minute (`src/lib/market-search.ts`, `/api/market-search`).

**Right items only** (`src/lib/relevance.ts`). Sites pad results with other things, so a listing whose words don't match the search (allowing plurals, small typos and other names for the same garment), or that is a kids' item, socks or a bundle, isn't valued as one. Search puts them under "other results", the deal finder skips them, and resale values are worked out from matching listings.

**Price drops.** When a scan finds a deal again at least 10% (and £1) cheaper, it moves back to the top marked "Price dropped" and alerts again. Dismissed and bought deals stay quiet.

**Saved searches keep checking.** Press *Watch this search*: on every deal scan (every 30 minutes on Pro; Free searches run only when asked) the server runs that search on eBay (and the extension's auto-search covers Vinted from your computer), saves new listings that clear your minimum profit to Deals, and notifies you: one alert per great deal (score 60+) and a single summary for the rest.

## Deal finder, saved items and notifications

- **Deal finder** (`/deals`): add a search such as "Ralph Lauren knit jumper". Vintify values it from eBay comparables, then scans eBay's official Browse API (newest first, under your max price) every 30 minutes. Each hit is scored 0 to 100 by profit after resale fees and postage, with bonuses for:
  - **Underpriced**: total cost under 70% of the resale value
  - **Misspelt brand**: found via common typos ("Ralph Loren", "Carhart"), so few buyers see it
  - **Weak listing**: fewer than 2 photos or a vague title, so you can relist it better
  - **Just listed**: in the last 24 hours
- **Saved** (`/saved`): bookmark deals to decide on later, and mark ones you bought.
- **Profit** (`/profit`, `src/lib/profit.ts`): free for everyone. What was paid, what it sold for, fees and profit by month and UK tax year, with a spreadsheet download. It gathers items and page listings marked as sold, deals marked as bought, and anything added by hand. Where no fee was typed in, the site's usual fee is used and the row says "about".
- **Notifications** (`/notifications`, bell in the sidebar): deals scoring 60+, "sold on X, remove it from Y" alerts, and listings live for 14+ days that need a refresh. Each event notifies once.
- **Scheduler**: starts with the server (`src/instrumentation.ts`). On serverless hosting, call `POST /api/jobs` from a cron instead and set `CRON_SECRET`.

### Why not a browser bot that searches and pastes?
Driving a browser tab to search Vinted or Depop and copy results breaks both platforms' terms (bots and scraping are banned), risks your accounts, and breaks whenever their pages change. eBay's official API gives the same data reliably and legally. For Vinted and Depop, the server's live search reads one page of public results per search on a best-effort basis (see Live search above), each search has "check by hand" links, and the extension's opt-in auto-search (below) can check them in the user's own browser.

## Accounts and subscriptions

Anyone can sign up with an email and password. They start on Free, and Pro is paid monthly through Stripe:

| Plan | Price | Searches | Items | Fakeometer checks | Saved searches |
| --- | --- | --- | --- | --- | --- |
| Free | £0 | 5 a week | none | none | 3, run only when asked |
| Pro | £14 | unlimited | 10 a week | 20 a week | 20, every 30 minutes |

Weeks start on Monday (UTC). The same search counts once a day. People who subscribed before the free plan keep their monthly limits: Base (£5, 40 items and checks, no longer sold) and early Pro (150 items and checks, `users.early_pro`). The owner has the early Pro limits.

**Pausing Pro**: new Pro sign-ups start paused. The owner turns them on (and off) on the Admin page (`src/lib/pro-sales.ts`). While paused, the site says the AI is unavailable; existing subscribers are unaffected. If the AI fails (for example, no API credit), people see "AI is unavailable right now", nothing is taken from their allowance, and items can be filled in by hand.

Plans live in `src/lib/plans.ts` and limits are enforced in `src/lib/allowance.ts`. Each item allows up to 6 AI runs, so one item can't be regenerated endlessly. Every query is scoped to the signed-in user (`src/lib/context.ts`), and eBay connections and extension keys are per user.

- **Owner**: the account whose email matches `VINTIFY_ADMIN_EMAIL` gets Pro for free and the Admin page (accounts, subscribers, monthly revenue). Data created before accounts existed is moved to the owner on first sign-up.
- **Stripe**: Checkout for new subscriptions, an in-place upgrade from Base to Pro (prorated), the Customer Portal for card changes, invoices and cancelling, and a webhook (`/api/stripe/webhook`) that keeps each user's plan in sync. With no `STRIPE_PRICE_*` set, the products and prices are created on first checkout using lookup keys.
- **Cancelling**: on the billing page, at the end of the paid month, or in the first 14 days straight away with a part refund. The app works out the refund and tells the owner, who sends it in Stripe.
- **Emails** (`src/lib/email.ts`, Resend): a welcome when someone signs up (`src/lib/welcome-email.ts`; keep it matching what Free and Pro include), password reset links, what was agreed when someone subscribes, a reminder about every six months, failed payments and cancellations. Nothing is sent until `RESEND_API_KEY` and `EMAIL_FROM` are set.
- **Bot check** (`src/lib/turnstile.ts`, Cloudflare Turnstile): on the sign-in, sign-up and forgotten-password forms only, once `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are set. If Cloudflare can't answer or the secret key is wrong, people are let through and the usual limits apply. If a browser blocks the check, signing in still works (20 tries every 10 minutes across the site), but signing up doesn't. Leave Cloudflare's **Bot Fight Mode** off: it covers the whole domain, can't be skipped for one address, and could block eBay's account-deletion notices, Stripe's webhook and the extension.
- **Before you take payments**: the Admin page lists what's still to set up (`src/lib/launch.ts`). With live Stripe keys, Pro sign-ups can't be turned on until it's done.
- **Photos**: listing photos are open to anyone with the address (eBay fetches them). Originals and Fakeometer photos need the owner's sign-in.
- **Without Stripe keys** in development, choosing a plan switches it on for free so you can test. In production the plan buttons are disabled until Stripe is set up.

## One-click eBay posting and sale detection

1. On **Settings**, click **Connect eBay** and sign in on eBay. Vintify stores a refresh token (scopes: inventory, account, fulfillment, identity).
2. Set the postcode you ship from, then save a postage price and a returns choice (Settings creates the eBay policies). You can instead paste your own policy IDs into `EBAY_*_POLICY_ID`. Posting needs an eBay **business** account: [eBay UK's policy](https://www.ebay.co.uk/help/policies/selling-policies/business-seller-policy?id=4710) limits third-party tools to business sellers, so private accounts get copy-across steps instead. The Royal Mail prices shown as a guide live in `src/lib/postage.ts` and hide themselves 120 days after the date they were checked.
3. On an item's **eBay** tab, pick the suggested category, check the item specifics (required ones are marked *), then **Publish**. Vintify creates the inventory item, the offer and publishes it, and stores the listing link. **Update** revises it and **End listing** withdraws it.
4. Every 30 minutes the server checks eBay orders. A sale marks the item sold, and you are told to remove it from Vinted and Depop. When you mark an item sold on Vinted or Depop, Vintify ends the eBay listing for you.

Photos are served to eBay from `APP_URL/api/files/...`, so posting only works once the app is online on https.

### Switching eBay selling on (one-off)

eBay needs a "RuName", its name for the address it sends sellers back to after they sign in. The owner sees these steps on **Settings** until it's done:

1. developer.ebay.com → Application Keys → **User Tokens** next to the Production keyset.
2. **Get a Token from eBay via Your Application** → add a redirect URL → choose **OAuth**.
3. Privacy policy URL `https://vintify.uk/privacy`; auth accepted and auth declined URL both `https://vintify.uk/api/ebay/callback`. Save.
4. Copy the RuName into the Railway variable `EBAY_RUNAME`.

Each Vintify user then connects their own eBay account from Settings. When someone closes their eBay account, eBay's account-deletion notice (`/api/ebay/account-deletion`) removes the eBay sign-in Vintify kept for them.

## Listing helper for Vinted and Depop

Vinted and Depop have no API for other apps to post, so Vintify never asks for those passwords and never posts for you. Under each listing on the item page:

- **Save photos**: the enhanced photos, shared straight to the camera roll or the Vinted/Depop app on a phone (downloads on a computer). **Copy whole listing** copies title, description, price and form fields in one go, next to the per-field Copy buttons.
- **Best time to post** (UK time, `src/lib/selling.ts`): Vinted Sun/Mon/Wed 7–10pm or 7–9am, Depop Sun/Mon/Tue 6–9pm or 8–10am, eBay Sun/Mon/Thu 7–9pm. Shows "now is a good time" or the next good time, and **Remind me** sends a Vintify notification then.
- **Is it getting seen?** Once marked listed, type in the listing's views and likes (or, on a computer, open your own listing and press *Send views to Vintify* in the extension, which reads them off the page). Vintify says whether it's doing fine, seen but not liked, liked but not sold, or needs a refresh, with tips for that site, a **refresh reminder** at the next good time, and **I've updated it**, which restarts the clock.
- **Background reminders** (every scheduler tick): due post/refresh reminders; a "how's it doing?" nudge 3 days after listing if no views were entered; a refresh alert when the views entered are low (under about half of 5 views a day); and the existing 14-day stale alert.

## Selling dashboard and sale alerts

`/selling` (`src/lib/selling-board.ts`) shows everything live on eBay, Vinted and Depop on one screen: price, days up, views, likes, what sold this month, and a to-do list (take down, confirm a sale, refresh, ready to post).

- **Items made in Vintify** appear once marked listed. **Listings made elsewhere** come from the seller's own Vinted or Depop page: they open it, click the extension's *Add my page to Selling*, and it scrolls the page and sends the listings to `/api/ext/my-page`. Listings are linked to Vintify items by listing id, or by an identical, unambiguous title. eBay listings made outside Vintify aren't imported.
- **Sales**: eBay sales are checked every scheduler tick once connected. On Vinted and Depop a "Sold" label, or a listing that has left the page, raises an alert and a question on Selling. Nothing is marked sold, or ended on eBay, until the seller confirms.
- **Watch my pages** (extension popup, off by default): opens the seller's own saved page in a background tab every 30 minutes (or 1 or 3 hours) while Chrome is open. When the page doesn't show views, it also opens one of the seller's listings per check, the one read longest ago; if no views turn up three times running, it stops trying for a day. This is automated access, which both sites prohibit, and it can be tied to the signed-in account, so the popup says so. If a site asks for a check, it switches itself off.
- **Views going up or down** (`src/lib/listing-stats.ts`): each reading of views and likes is stored for 30 days (table `listing_stats`). Selling shows what a listing gained in the last day and, once there are two days of readings, whether that's more or fewer than the day before.
- **Alerts on phones and computers** (Web Push, `src/lib/push.ts`): *Turn on alerts* on Selling. Sales, take-down, refresh and time-to-post alerts are pushed; deals stay in the app. iPhones need Vintify added to the Home Screen first. Signing keys are generated on first use and stored in the database.
- **Time to post**: on Sunday, Monday and Wednesday evenings, one reminder if items are ready but not posted anywhere.

## Deploy (Railway + vintify.uk)

The repo has a `Dockerfile` (Next.js standalone output) and `railway.json` (health check on `/api/health`). Data lives in SQLite and on disk, so the service needs a **volume mounted at `/data`** and **one replica**. Required variables: `SESSION_SECRET`, `VINTIFY_ADMIN_EMAIL`, `APP_URL`, and the Stripe keys; then add the Claude and eBay keys from `.env.example`. Background jobs run inside the server; on serverless hosts call `POST /api/jobs` with `Authorization: Bearer $CRON_SECRET` instead.

## Browser extension for Vinted and Depop

Vinted and Depop have no public API and ban bots, so Vintify works with them through a Chrome extension (`extension/`) that acts when you click, on the page you have open, and never presses Post for you.

**Auto-search (opt-in, off by default).** Switched on in the extension popup, it checks the user's saved deal searches every 30 minutes. Each round opens up to 6 searches, one at a time, in a background tab of the user's own browser; the page loads and is scrolled slowly for about 30 seconds, the listings on screen are read and the tab is closed, with 15–45 s random pauses between searches. Listings are scored by `/api/ext/autoscan` with the usual deal scoring; ones that clear the search's minimum profit are saved to Deals, the best ones raise a Vintify notification, and the extension shows a Chrome notification. (Live search is described under Live search above.) This is still automated browsing, which both sites' terms prohibit, so it is the user's choice and risk.

- **Fill from Vintify** (sell page): adds the photos and fills title, description and price. Brand, size, condition, colour and category use the sites' own pickers, so the panel shows each value with a Copy button.
- **Score deals** (any search or shop page): reads the listings on screen, estimates resale from eBay comparables, shows profit and a score on each card, and saves good ones to Deals.
- **Sync sold items** (your sold/orders page): matches sales to your items. You tick the real ones, Vintify marks them sold, ends the eBay listing if connected, and alerts you to remove it elsewhere.

Install: Settings → Browser extension → Download (served from `/vintify-extension.zip`, built by `npm run ext:zip` before every build). Unzip, open `chrome://extensions`, turn on Developer mode, Load unpacked. Then click the icon and paste your address and the extension key from Settings. The API lives under `/api/ext/*` and only accepts that key.

Page layouts on Vinted and Depop change, so the form and card readers use labels and links rather than fixed CSS classes. If something stops filling, the Copy buttons still work.

## Platform rules (important)

- **Deleting and reposting**: Vintify never suggests it. Vinted's catalogue rules allow one listing per item and reseller guides warn against reposting, so old listings get "refresh" tips instead: a new first photo, a lower price or an offer.
- **eBay**: official APIs exist for searching (Browse), and for listing, revising and ending items (Sell Inventory API, needs the seller to sign in with eBay OAuth). Fully automatable within terms.
- **Vinted and Depop**: no public listing or search API, and their terms prohibit bots, scrapers and automated posting. Automating them risks a permanent ban. Vintify therefore *prepares* everything and the browser extension fills it in while the seller watches and presses Post. Depop has a selling API for approved business partners; it's worth applying once volume justifies it.
- Fees and limits in `platforms.ts` are estimates; check them against each platform's help pages.

## Roadmap

- **Done**: eBay sign-in, publish, revise, end, and order sync with delist alerts.
- **Phase 2, sync the rest**: Vinted/Depop sale emails parsed (from the seller's own inbox, with consent) to auto-mark sold.
- **Phase 4, alerts everywhere**: email and phone push for notifications.
- **Scale-up**: Postgres, S3 photo storage, background-removal option.

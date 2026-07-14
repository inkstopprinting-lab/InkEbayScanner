# eBay Listing Scanner — Vercel Setup Guide

This turns your scanner into a full tool: photo → AI analysis → **live eBay listing**,
with your eBay keys held safely on the server, never in the browser.

## Folder map — where every file goes

```
ebay-vercel-app/
├── api/
│   ├── _ebayAuth.js         (shared helper — no setup needed, just leave it)
│   ├── ebay-login.js        (visit once to connect your eBay account)
│   ├── ebay-callback.js     (eBay redirects here automatically)
│   ├── ebay-policies.js     (visit once to find your policy IDs)
│   └── publish-listing.js   (the button in your app calls this)
├── public/
│   └── index.html           (your scanner — this is what you actually see/use)
├── package.json
├── vercel.json
└── .env.example             (a checklist — copy real values into Vercel, not here)
```

You do not need to edit any of the `api/` files yourself — just place them in your
project exactly as they are. The only things you'll type in are **environment
variables** in Vercel's dashboard.

---

## Step 1 — Create the Vercel project

1. Go to vercel.com → **Add New → Project**.
2. Easiest path: create a new GitHub repo, drag all the files/folders above into
   it (keeping the folder structure), push it, then import that repo in Vercel.
   (Alternative: install the Vercel CLI with `npm i -g vercel`, `cd` into this
   folder, and run `vercel` — it deploys directly without GitHub.)
3. Once deployed, Vercel gives you a URL like `https://your-app.vercel.app`.
   Everything below assumes that's your domain.

## Step 2 — Register your app in the eBay Developer Portal

1. Go to developer.ebay.com → **My Account → Keys** (you said you already have
   a keyset — good, use that one).
2. Under that keyset, find **User Tokens → Get a Token from eBay via Your
   Application** and set up a **RuName** (eBay's redirect-name system — it's
   a short string, not your literal URL). When it asks for your **Accept URL**
   and **auth accepted URL**, enter:
   `https://your-app.vercel.app/api/ebay-callback`
3. Note down: **App ID (Client ID)**, **Cert ID (Client Secret)**, and the
   **RuName**.

## Step 3 — Add environment variables in Vercel

In your Vercel project → **Settings → Environment Variables**, add (see
`.env.example` for the full list with comments):

| Variable | Value |
|---|---|
| `EBAY_CLIENT_ID` | your App ID |
| `EBAY_CLIENT_SECRET` | your Cert ID |
| `EBAY_REDIRECT_URI` | your RuName from Step 2 |
| `EBAY_ENV` | `sandbox` (switch to `production` later) |
| `EBAY_MARKETPLACE_ID` | `EBAY_US` |
| `SELLER_COUNTRY` | `US` |
| `SELLER_POSTAL_CODE` | your zip code |

Leave `EBAY_REFRESH_TOKEN` and the three policy ID variables **blank** for now
— you'll fill those in over the next two steps. **Redeploy** the project after
saving variables (Vercel does this automatically on save, or trigger it
manually from the Deployments tab).

## Step 4 — Connect your eBay account (one-time)

1. Visit `https://your-app.vercel.app/api/ebay-login` in your browser.
2. Log into eBay (sandbox test account, or your real one once `EBAY_ENV` is
   `production`) and approve access.
3. You'll land on a page showing a long refresh token in a text box.
4. Copy it → paste it into Vercel as `EBAY_REFRESH_TOKEN` → redeploy.

You only repeat this if the token ever expires (about 18 months).

## Step 5 — Enable Business Policies & grab your policy IDs

eBay requires every listing to reference a shipping (fulfillment), payment,
and return policy.

1. In eBay Seller Hub → **Account → Business Policies**, make sure policies
   are turned on (eBay creates sensible defaults for most sellers
   automatically).
2. Visit `https://your-app.vercel.app/api/ebay-policies` in your browser —
   it returns JSON listing your policies and their IDs.
3. Pick the ones you want to use and paste their IDs into
   `EBAY_FULFILLMENT_POLICY_ID`, `EBAY_PAYMENT_POLICY_ID`, and
   `EBAY_RETURN_POLICY_ID` in Vercel → redeploy.

## Step 6 — Turn on photo storage (Vercel Blob)

Your photos need a public URL for eBay to fetch them — Vercel Blob handles
this automatically.

1. In your Vercel project → **Storage** tab → **Create Database** → **Blob**.
2. Connect it to this project. Vercel automatically adds the
   `BLOB_READ_WRITE_TOKEN` environment variable for you — nothing to copy by
   hand.

## Step 7 — Test in Sandbox

With `EBAY_ENV=sandbox`, open your app, scan an item, and tap **Publish to
eBay**. Check the response message under the button — it'll show the SKU and
offer ID on success, or the exact failing step if something's missing (usually
a missing policy ID or category lookup issue).

## Step 8 — Go live

Once a sandbox listing publishes successfully end to end:

1. Repeat Steps 2, 4, and 5 using your **production** keyset instead of
   sandbox (same steps, different eBay environment).
2. Set `EBAY_ENV=production` in Vercel and redeploy.
3. Tap **Publish to eBay** for real — the success message will include a link
   to the live listing.

---

## Troubleshooting

- **"Missing EBAY_CLIENT_ID..." error** → an environment variable isn't set,
  or you forgot to redeploy after adding it.
- **Publish fails at "create-offer" step** → almost always a missing or
  invalid policy ID — revisit Step 5.
- **Publish fails at "category-lookup" step** → the automatic category
  guesser couldn't match your item; set `EBAY_DEFAULT_CATEGORY_ID` in Vercel
  as a fallback (look up a category ID via eBay's category search page).
- **Images don't show on the listing** → confirm the Blob store from Step 6
  is actually connected to this project.

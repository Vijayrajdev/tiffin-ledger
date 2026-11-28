<p align="center">
  <img src=".github/readme/banner.svg" alt="Tiffin Ledger: every meal counted, every Friday settled" width="100%">
</p>

<p align="center">
  <a href="https://tiffin-ledger-three.vercel.app"><img alt="Open the app" src="https://img.shields.io/badge/open-the_app_→-EF8557?style=flat-square"></a>
  <img alt="Installable" src="https://img.shields.io/badge/installs_on-iPhone_·_Android_·_laptop-226192?style=flat-square">
  <img alt="Works offline" src="https://img.shields.io/badge/works-offline_·_syncs_later-1f2a36?style=flat-square">
  <img alt="Free to run" src="https://img.shields.io/badge/runs_on-free_plans_·_no_card-EAE6DE?style=flat-square&labelColor=EAE6DE&color=EAE6DE">
  <img alt="React 19" src="https://img.shields.io/badge/React_19_·_Vite_·_Tailwind_4-226192?style=flat-square">
</p>

<h3 align="center"><i>Pay for what you ate. Nothing more.</i></h3>

Tiffin Ledger keeps the bill for a cloud-kitchen meal subscription. Set your usual breakfast, lunch and dinner once
(plain or with egg), cancel only what you skip, and settle up on payday (Friday, or any day you choose): one week, two weeks or a whole month at a time.
Every payment becomes a PDF bill you can send to the kitchen on WhatsApp, with your payment screenshot attached.

<p align="center">
  <img src=".github/readme/screens.png" alt="Today, Calendar and a paid bill on an iPhone" width="100%">
</p>

<br>

## 01 &nbsp;·&nbsp; What it does for you

| | Screen | You… | It… |
|:-:|---|---|---|
| ✦ | **Today** | Tap *Skip · Plain · Egg* for each meal, or cancel the whole day | Bills your usual meals automatically and shows what's due on Friday |
| ▦ | **Calendar** | Tap any day to change it | Shows plain, egg, skipped, cancelled and paid days at a glance, with month totals |
| ⁂ | **Bills** | Pick *to this payday*, *next payday*, *month end* or any date, then **Pay with UPI** or mark it paid | Works out the total, opens your UPI app with the amount filled in, makes the PDF and opens the share sheet |
| ⬡ | **Prices** | Change a price and say when it starts | Keeps the old price for earlier days, so past bills never change by accident |
| ⌘ | **Settings** | Set your payday, usual meals per weekday and reminder times | Sends a daily nudge and keeps a backup file if you want one |

<br>

## 02 &nbsp;·&nbsp; The bill it makes

<p align="center">
  <img src=".github/readme/bill.png" alt="A Tiffin Ledger PDF bill" width="560">
</p>

- An ink-blue header with the dates in large type and a **PAID** stamp
- The total with days, meals, cancellations and the average per day
- **What you had, by meal**, with a separate line whenever a price changed mid-period
- **Day by day**: every date with plain/egg tags, cancelled days, your notes and a subtotal for each week ending on payday
- **Payment proof**: your UPI screenshot, cropped to the part that matters, on the last page

> [!TIP]
> When you add a screenshot, **Auto trim** removes the phone's status bar and plain borders. Drag the corners to keep just the amount, date and UPI reference.

> [!NOTE]
> **Pay with UPI is free.** Add the kitchen's UPI ID in **Settings → Bill details**. On a phone, the button opens GPay, PhonePe, Paytm or any UPI app with the amount and a note filled in; on a laptop it shows a QR code to scan. The money goes straight from your bank to the kitchen's: no gateway, no fees, and Tiffin Ledger never sees your PIN. When you come back, it asks whether the payment went through and marks the bill paid.

<br>

## 03 &nbsp;·&nbsp; How the total is worked out

| | |
|---|---|
| **Usual meals by default** | Each weekday has usual meals, billed from your start date unless you change or cancel them. |
| **Prices have start dates** | Every day is billed at the price in force on that day. A rise from the 23rd shows up as its own line. |
| **No gaps** | A payment always starts on the first unpaid day. You only choose how far it reaches. |
| **Paying ahead is fine** | Cancel a meal in a period you've already paid for, and the difference comes off your next bill as *Changes to Bill #N*. |
| **Nothing silently rewritten** | Paid bills keep the exact lines you paid for, so their PDFs never change. |

The rules live in [`src/lib/billing.ts`](src/lib/billing.ts) and are covered by tests in [`billing.test.ts`](src/lib/billing.test.ts).

<br>

## 04 &nbsp;·&nbsp; Put it on your phone

| | |
|---|---|
| **iPhone / iPad** | Open the app in **Safari** → **Share** → **Add to Home Screen**, then open it from the Home Screen. |
| **Android** | Open it in **Chrome** → **⋮** → **Install app**. |
| **Laptop** | Chrome or Edge shows an install icon in the address bar. Or just keep it in a tab. |

It opens full-screen like a native app, works offline, and syncs when you're back online. Sign in with Google on each device to see the same data everywhere.

<br>

## 05 &nbsp;·&nbsp; Reminders after every meal

Each reminder has its own switch, time and **Preview** button in **Settings → Reminders**:

| | Default | It says… |
|:-:|---|---|
| ◐ **Breakfast** | 09:30 | *Breakfast · did it arrive?* Breakfast · ₹40 is on today's bill. Skipped it? Tap to cancel. |
| ● **Lunch** | 14:00 | *Lunch · did it arrive?* Lunch (egg) · ₹100 is on today's bill… |
| ◑ **Dinner** | 21:00 | *Dinner · did it arrive?* … |
| ✦ **End of day** | off | One summary of all three meals |
| ⁂ **Payday** | 10:00 | *Payday · settle your tiffin bill* (on your payday: Friday, or the day you choose) |

The meal and price are read from your ledger when the reminder is sent. With **Only for meals I'm having** on, a skipped or cancelled meal stays quiet.

- **Push notifications** come from a small Vercel function ([`api/reminders.ts`](api/reminders.ts)), called every 5 minutes by a free [cron-job.org](https://cron-job.org) job, with a GitHub Actions schedule ([`.github/workflows/reminders.yml`](.github/workflows/reminders.yml)) as backup, and delivered by Firebase Cloud Messaging. On iPhone, use the Home Screen app (iOS 16.4+).
- **Calendar alarms:** **Add to Calendar** puts the same reminders into your phone's calendar. No server or permissions needed.

The schedule and wording live in [`api/_lib/plan.ts`](api/_lib/plan.ts), shared by the server and the Settings previews, and are covered by tests.

<br>

## 06 &nbsp;·&nbsp; Your data

- Sign in with **Google**. Data is stored in **Firestore** under your account, and [security rules](firestore.rules) let only you read or write it.
- A local copy is kept on each device, so the app works without signal.
- Payment screenshots are compressed to well under 0.5 MB and loaded only when you open a bill.
- **Settings → Backup** downloads everything as one JSON file, and can restore it.

```
users/{uid}                    settings, usual meals, reminder time
users/{uid}/days/{YYYY-MM-DD}  changes from the usual meals
users/{uid}/prices/{id}        price versions with start dates
users/{uid}/payments/{id}      paid bills, with the exact lines that were billed
users/{uid}/proofs/{id}        payment screenshots
users/{uid}/tokens/{token}     devices that receive reminders
access/{uid}                   sign-in requests: status (pending/approved/…) and plan
```

<br>

## 07 &nbsp;·&nbsp; Who can use it

Tiffin Ledger is **invite-only**. Anyone can sign in with Google, but they wait on an *Almost there* screen until an admin approves them.

| | |
|---|---|
| **New sign-in** | Lands on the waiting screen. The admin gets a push notification and a badge on **Settings**. |
| **Admin** | Approves, declines or revokes people in **Settings → People & access**. Approval opens the person's app instantly, and revoking closes it. |
| **Enforced by the database** | [Firestore rules](firestore.rules) refuse every read and write of a ledger until its owner is approved, so it can't be bypassed from the browser. |
| **Plans** | Everyone is on **Free · early access**. Each account already carries a `plan` field, ready for paid plans later. |

Admins are listed in `ADMIN_EMAILS`, which is kept out of git. `npm run deploy:firebase` fills it into the rules, and the rules are covered by emulator tests (`npm run test:rules`, needs Java 21).

<br>

## 08 &nbsp;·&nbsp; Run it yourself

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/Vijayrajdev/tiffin-ledger.git
cd tiffin-ledger
npm install
npm run dev        # http://localhost:5173 (no .env.local = Preview mode, data stays in the browser)
npm test           # billing tests
```

<details>
<summary><b>Connect your own Firebase + Vercel</b></summary>
<br>

1. **Firebase** (Spark plan is enough): create a project, enable **Authentication → Google**, create **Firestore**, register a **Web app**, and generate a **Web Push key** under Cloud Messaging.
2. Copy [`.env.example`](.env.example) to `.env.local`, fill in the `VITE_FIREBASE_*` values, and set `ADMIN_EMAILS` to your Google address.
3. `npx firebase login`, put your project id in `.firebaserc`, then `npm run deploy:firebase` (security rules + a tiny redirect page).
4. **Vercel**: import the repo and add these environment variables:

   | Name | Value |
   |---|---|
   | `VITE_FIREBASE_*` | Same as `.env.local`. These are public identifiers; mark them **Config** if Vercel warns. |
   | `FIREBASE_SERVICE_ACCOUNT` | The JSON from **Firebase → Project settings → Service accounts → Generate new private key**. Mark it **Sensitive**. |
   | `CRON_SECRET` | Any long random string. |
   | `ADMIN_EMAILS` | Same as `.env.local`. Used to alert admins about new sign-ups. |

5. **Firebase → Authentication → Settings → Authorized domains**: add your Vercel domain.
6. **Google Cloud → Credentials → Web client**: add `https://<domain>` as a JavaScript origin and `https://<domain>/__/auth/handler` as a redirect URI.
7. **cron-job.org** (free): create a job for `https://<domain>/api/reminders?key=<CRON_SECRET>`, every 5 minutes.
8. **GitHub → Settings → Secrets → Actions**: add the same `CRON_SECRET` for the backup schedule. If your domain isn't the default, set the repository variable `APP_URL`.

`vercel.json` proxies `/__/auth` to Firebase so Google sign-in runs on your own domain, which is what makes it work inside the iPhone Home Screen app.

</details>

<br>

## 09 &nbsp;·&nbsp; Questions

<details>
<summary><b>I forgot to cancel a meal last week and already paid.</b></summary>
<br>
Change the day anyway. It's marked as paid, and the difference shows up on your next bill as <i>Changes to Bill #N</i>.
</details>

<details>
<summary><b>The kitchen raised its prices.</b></summary>
<br>
Open <b>Prices → Change prices</b> and pick the date the new prices start. Earlier days keep the old prices.
</details>

<details>
<summary><b>I'm not getting reminders on my iPhone.</b></summary>
<br>
Reminders only work in the Home Screen app. Open it from the Home Screen, go to <b>Settings → Daily reminder</b>, turn it on and allow notifications, then tap <b>Send a test</b>. Or use <b>Add to Calendar</b> instead.
</details>

<details>
<summary><b>Share PDF downloaded a file instead of opening WhatsApp.</b></summary>
<br>
On a computer the PDF downloads; on phones it opens the share sheet. If the button says <b>Prepare PDF</b>, tap once to make it, then tap <b>Share PDF</b>. iPhone only opens the share sheet from a direct tap.
</details>

<details>
<summary><b>I signed in but it says "Almost there".</b></summary>
<br>
New accounts need the admin's approval. Leave the page open: it opens the app by itself as soon as you're approved.
</details>

<details>
<summary><b>My UPI app refused the payment from the link.</b></summary>
<br>
Some UPI apps limit link payments to personal UPI IDs. Use <b>Show QR</b> and scan it from the UPI app, or pay as usual and tap <b>Mark as paid</b>.
</details>

<details>
<summary><b>Light or dark?</b></summary>
<br>
It follows your phone. To force one, use <b>Settings → Appearance</b>.
</details>

<br>

---

<p align="center">
  <img src="public/favicon.svg" width="44" alt=""><br>
  <b>TIFFIN LEDGER</b><br>
  <sub>Built by <a href="https://vijayraj.vercel.app">Vijay Raj C K</a> · design language shared with <a href="https://github.com/Vijayrajdev/Pipewright">Pipewright</a></sub>
</p>

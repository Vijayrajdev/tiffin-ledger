# Tiffin Ledger

A meal-bill tracker for a cloud-kitchen subscription. You set your usual breakfast, lunch and dinner (plain or with egg), cancel the days or meals you skip, and settle up on Friday for one week, two weeks or a month. Each payment produces a PDF bill you can send to the kitchen.

Built with React, TypeScript, Vite and Tailwind as an installable web app (PWA). It's hosted on Vercel, with Firebase providing Google sign-in, sync, offline storage and daily push reminders.

## How billing works

- **Usual meals** are billed every day from your start date unless you change or cancel them. Usual meals have start dates, so changing them never rewrites past days.
- **Prices** have start dates too. Each day is billed at the price in force on that day.
- **Payments** always start on the first unpaid day, so there are no gaps. You choose how far each one covers (to this Friday, next Friday, month end, or any date).
- **Changes to paid days** (a meal you forgot to cancel, a price fixed later) are never applied silently. The difference is added to or taken off your next bill and listed on it as "Changes to Bill #N".

The billing engine is in `src/lib/billing.ts`, and its tests are in `src/lib/billing.test.ts`.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # billing tests
npm run build      # production build in dist/
npm run preview    # serve the build (service worker on) at http://localhost:4173
```

Without a `.env.local` the app runs in **Preview mode**: everything works except sign-in, sync and reminders, and data stays in that browser.

## Hosting and backend

- **Vercel** hosts the app. Importing this GitHub repo in Vercel means every push to `main` redeploys.
- **Firebase** (project `tiffin-ledger-af37e`) provides Google sign-in, the Firestore database and the reminder functions. Its hosting serves only `firebase-hosting/`, which redirects to Vercel and provides the sign-in helper files that `vercel.json` passes through.

Live app: <https://tiffin-ledger-three.vercel.app>

### Vercel environment variables

In **Vercel → Project → Settings → Environment Variables**, add the same `VITE_FIREBASE_*` values as in `.env.local`, with one difference:

- `VITE_FIREBASE_AUTH_DOMAIN` is only used locally. In production the app signs in on its own domain.

`vercel.json` proxies `/__/auth/*` to Firebase, so sign-in runs on the app's own domain. That's what makes Google sign-in work in the iPhone Home Screen app.

### Firebase console (one time)

- **Authentication → Settings → Authorized domains:** add the Vercel domain.
- **Usage and billing:** the project must be on **Blaze** for the reminder functions. Set a budget alert. One person's usage stays inside the free allowance.

### Deploy the backend

```bash
npx firebase login
# functions/.env holds APP_URL, the address a tapped reminder opens (your Vercel URL)
npm run deploy:firebase     # Firestore rules, Cloud Functions and the redirect page
```

## Reminders

- `dailyReminder` (in `functions/src/index.ts`) runs every 5 minutes. It sends a notification shortly after each person's reminder time, in their own time zone, at most once a day. The message lists today's meals, and on Friday it also says the bill is ready to settle.
- `sendTestReminder` powers **Settings → Send a test**.
- **iPhone/iPad:** in Safari, tap **Share → Add to Home Screen**, then open the app from the Home Screen and turn reminders on there. Web push on iOS only works for Home Screen apps.
- Each device you enable gets its own reminder.

## Data layout (Firestore)

```
users/{uid}                    settings, usual meals, reminder time
users/{uid}/days/{YYYY-MM-DD}  changes from the usual meals
users/{uid}/prices/{id}        price versions with start dates
users/{uid}/payments/{id}      paid bills, including the exact lines that were billed
users/{uid}/tokens/{token}     devices that receive reminders
```

Security rules (`firestore.rules`) let each person read and write only their own `users/{uid}` tree.

## App stores (later)

The app is ready to wrap with Capacitor: `npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios`, then `npx cap init "Tiffin Ledger" com.yourname.tiffinledger --web-dir dist`. For native notifications, swap web push for `@capacitor/push-notifications`. The server side stays the same, because FCM delivers to Android and iOS devices too. A 1024×1024 store icon is at `public/icons/store-icon-1024.png`.

## Design

The look comes from Pipewright: ivory paper, ink blue `#226192`, coral `#ef8557`, hairline grids, Archivo (extra-wide) headings, Instrument Serif italic accents, Geist body text and JetBrains Mono figures. Fonts are bundled so they work offline. Light and dark themes follow the system or a setting.

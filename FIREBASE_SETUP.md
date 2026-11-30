# Live scoring — Firebase setup (one time, ~10 min, free)

The live board (`live.html`) stores and syncs scores through **Firebase Firestore**. It's free
(Spark plan, no credit card) and nowhere near the limits for 8 players over a weekend.

## 1. Create the project
1. Go to <https://console.firebase.google.com> → **Add project**.
2. Name it (e.g. `big-cedar-2027`). You can **skip Google Analytics**.

## 2. Turn on Firestore
1. Left menu → **Build → Firestore Database** → **Create database**.
2. Choose **Start in test mode** → pick a location near you → **Enable**.
   - Test mode allows open read/write for 30 days — fine to get going.
   - For the whole trip, paste the rules below (Firestore → **Rules** → publish):
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /{coll}/{doc} {
         allow read: if true;
         allow write: if coll in ['scores','players','cup','meta'];
       }
     }
   }
   ```

## 3. Get your web config
1. Project settings (⚙ top-left) → **Your apps** → click the **Web** icon `</>`.
2. Register the app (nickname anything; you do **not** need Hosting).
3. Copy the `firebaseConfig` values shown.

## 4. Paste into the repo
Open `firebase-config.js` and replace the `PASTE_...` placeholders with your values. Commit & push.
The keys are **safe to be public** — that's normal for a Firebase web app.

## 5. Turn on GitHub Pages
Repo → **Settings → Pages** → deploy from `main` / root. Your site:
- Brochure: `https://matt-lamarca-323.github.io/big-cedar-2027/`
- Live board: `https://matt-lamarca-323.github.io/big-cedar-2027/live.html`

Send the live link to the group. Each guy taps his name, sets a 4-digit PIN once, and scores away.

## How it works
- **players** — each guy's name + PIN hash (set on first login).
- **scores** — one doc per `round__player`, hole-by-hole; updates live.
- **meta/config** — course ratings/slopes, per-round handicaps, teams, session types (edit in the Setup tab).
- **cup** — Ryder Cup points per round (edit in the Ryder Cup tab).

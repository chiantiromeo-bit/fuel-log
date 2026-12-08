# Fuel Log: personal nutrition tracker

A phone app (a PWA, which installs from Chrome) for tracking food, macros, vitamins and minerals. It is built for **accuracy**:

- Every number comes from an official database or a label you checked yourself. The order of trust is:
  1. Health Canada **Canadian Nutrient File** (CNF)
  2. **USDA** FoodData Central (Foundation, SR Legacy, FNDDS)
  3. Labels
  4. **Open Food Facts**
  5. Your own entries

  Each food shows a badge: **Verified**, **Label**, **Community** or **Custom**.
- The app never invents a value. If a source has no number for a nutrient, it shows **"no data"**, not 0. Totals show "≥" when some foods are missing that nutrient.
- 75 automated tests check the app's database against official values for 39 foods. An independent Python reader of the official files produced those reference values.
- Your log stays **on your phone** (browser storage). There is no account and no server.

What's in it:
- Search in English or French. It handles typos, plurals and missing accents.
- Barcode scan, with a label photo (OCR) as the fallback.
- Grams first, with official portion sizes (1 large egg, 250 ml…).
- Raw/cooked toggle with USDA cooking yields.
- Recipes: ingredients plus the weight of the finished pot.
- Saved meals and "repeat yesterday".
- Quick log by text or voice. You confirm every item before anything is saved.
- Today vs targets, week/month charts, top foods for any nutrient, and day types (rest / training / hard / meet).
- CSV export and a JSON backup.

---

## 1. Set it up on your computer (once)

You need **Windows**, **Node.js 24+**, and **~4 GB of free disk space** (1.6 GB of downloads plus working files).

1. Install Node.js. Get the **LTS** version from https://nodejs.org and keep the defaults. Afterwards, open a **new** PowerShell window.
2. Install Git from https://git-scm.com/download/win (defaults are fine). You'll need it to put the app online.
3. In PowerShell, go to this project folder and run the one-command setup:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup.ps1
   ```

   It does five things, in order:
   1. Installs libraries.
   2. Downloads the official databases. The first time takes 10–40 minutes; Open Food Facts alone is 1.5 GB.
   3. Builds the food database (~2 min).
   4. Runs the accuracy tests.
   5. Builds the app.

   If it stops, read the red message and check [Troubleshooting](#troubleshooting). Running it again is safe, because finished downloads are skipped.

4. Try it on the computer:

   ```powershell
   npm run preview
   ```

   Open the `http://localhost:4173` link it prints. The first load unpacks the food database (~25 MB download, then 62 MB on the device). After that it works offline.

## 2. Put it online and on your Android phone (free, GitHub Pages)

Chrome only allows the camera, microphone and app install on **https** sites. GitHub Pages gives you one for free. Do these steps once:

1. **Create a GitHub account** at https://github.com/signup. You can choose any username; it appears in your app's address.
2. **Create an empty repository.** In GitHub, click **+** → **New repository**, name it `fuel-log`, and choose **Public**. (Free Pages needs a public repository. Your food log is *not* in it, because the log lives only on your phone.) Leave "Add a README" unticked, then click **Create repository**.
3. **Connect this folder to the repository and upload the code.** Replace `YOUR-USERNAME` below with your GitHub username:

   ```powershell
   git remote add origin https://github.com/YOUR-USERNAME/fuel-log.git
   ```

   ```powershell
   git push -u origin main
   ```

   A browser window opens the first time and asks you to sign in to GitHub. That's Git Credential Manager, and it's normal.
4. **Upload the built app:**

   ```powershell
   npm run deploy
   ```

5. **Turn on Pages.** In your repository on GitHub, go to **Settings** → **Pages**. Under "Build and deployment", set **Source: Deploy from a branch** and **Branch: `gh-pages`**, folder **`/ (root)`**, then click **Save**. After 1–3 minutes the app is live at `https://YOUR-USERNAME.github.io/fuel-log/`.
6. **Install it on your phone.** On your Android phone, open that address in **Chrome**. Tap **⋮** → **Add to Home screen** (or **Install app**) → **Install**. Open it from the home screen once while on Wi-Fi so it can download the food database. After that it works without internet; only live Open Food Facts lookups for unknown barcodes need a connection.
7. **Allow the camera.** The first time you tap **Scan barcode** or **Label photo**, Chrome asks for the camera. Tap **Allow**.
8. **Allow the microphone, if you want voice logging.** The first time you tap **🎤 Speak**, tap **Allow**. Note that Chrome's speech recognition sends the audio to Google to turn it into text. Typing in the same box works without that.

No API keys or paid services are needed.

**Then, in the app:** go to **Me**, enter your age, height, weight and activity level, and tap **Save profile**. Your targets appear on Today and Trends. They are starting points from Health Canada and sports-nutrition guidelines, so check them with a sports dietitian or your doctor.

### Updating the app after changes

```powershell
npm run build
```

```powershell
npm run deploy
```

On the phone, close and reopen the app (twice, if the change doesn't show the first time).

## 3. Updating the food databases

The sources are updated now and then: CNF yearly, USDA twice a year, Open Food Facts daily. To refresh:

```powershell
npm run download -- --force
```

```powershell
npm run build-db
```

```powershell
npm test
```

```powershell
npm run build
```

```powershell
npm run deploy
```

- `--force` downloads everything again. To refresh a single source, use `--force=off` (or `cnf`, `fdc_foundation`, `fdc_sr`, `fdc_fndds`).
- If a new source version changes a value, `npm test` shows exactly which food and nutrient differ from the reference.
- To refresh the reference values themselves, run `python -I tests/reference/make_reference.py 055577101100 0055872101188 0056800510164 0068721006008`. The barcodes are the Open Food Facts test products, and the script needs Python 3.
- The phone downloads the new database automatically the next time the app opens online.
- The download URLs live in `scripts/data/sources.ts`. If a source moves its files, update the URL there.

## How accurate is it? (what to know)

- **Verified** foods (CNF/USDA) are lab analyses or official calculations. FNDDS values are USDA calculations from recipes, and the food page says so.
- **Community** foods (Open Food Facts) are typed in by volunteers. The app drops entries that fail plausibility checks: negative values, sugars above carbs, calories that don't match protein + carbs + fat, and similar. Canadian labels don't have to list magnesium, zinc, vitamin D, vitamin C or B12, so a "0" for those in Open Food Facts usually means "not on the label". The app stores it as **no data**. Compare a community product with its package once.
- **Labels** are legally allowed to be off by ±20% and are rounded.
- **Without a kitchen scale**, use the official portions ("1 medium banana = 118 g", "250 ml") instead of guessing grams. A cheap scale (~$15) is the biggest accuracy upgrade for things like pasta, rice and meat.
- **Raw vs cooked:** weigh the way the entry says. 100 g of raw chicken is not 100 g cooked.
- **Photo logging** (AI guesses from a picture of a plate) was left out on purpose, because its numbers would be estimates.

## Troubleshooting

| Problem | Fix |
|---|---|
| `node` is not recognized | Install Node.js 24+ from nodejs.org, then open a **new** PowerShell window. |
| `running scripts is disabled on this system` | Run the setup exactly as shown, `powershell -ExecutionPolicy Bypass -File .\setup.ps1`. That only affects this one run. |
| `npm install` fails with `ECONNRESET` or a timeout | This project's `.npmrc` already uses the `registry.yarnpkg.com` mirror (it was needed on the machine where it was built). If that mirror is the problem on your network, delete `.npmrc` to use npm's normal registry, then retry. |
| A download fails or stops | Run `npm run download` again; it resumes and skips finished files. If one source keeps failing, its URL may have changed: see `scripts/data/sources.ts`. |
| Build runs out of memory | Close other programs and run `node --max-old-space-size=4096 scripts/data/build.ts`. |
| Tests fail after a database update | The source changed a value. The test message names the food and nutrient. Check the source's website, then regenerate the reference values (see section 3). |
| App says "food database could not be found" | `npm run build-db` wasn't run before `npm run build`. Run both, then `npm run deploy`. |
| "Camera permission was denied" | In Chrome, tap the icon left of the address → **Permissions** → **Camera** → **Allow**. In Android Settings → Apps → Chrome → Permissions → Camera, it must also be allowed. Then reload. You can always type the barcode instead. |
| Barcode not found | The app checks your foods, then the offline database, then Open Food Facts online. If nobody has entered the product, use **Label photo** to read the Nutrition Facts table, or enter it by hand. |
| Microphone / voice doesn't work | Allow the microphone like the camera above. Voice needs internet (Google's speech service). |
| App stores "in memory only" (re-downloads every time) | Chrome blocked on-device storage, which can happen in Incognito or when storage is almost full. Use a normal tab and free some space. |
| I want to move my log to a new phone | **Me** → **Download full backup (JSON)**, send the file to the new phone, then **Me** → **Restore a backup**. |
| Clearing Chrome data deleted my log | Browser storage is the only copy, so download a backup now and then. |

## Your git identity

Commits in this folder are signed as `Nutrition Tracker <nutrition-tracker@localhost>`, a placeholder. To use your own name for future commits (the email can be GitHub's private `…@users.noreply.github.com` address shown under GitHub → Settings → Emails):

```powershell
git config user.name "Your Name"
```

```powershell
git config user.email "you@users.noreply.github.com"
```

## Project layout

| Path | What |
|---|---|
| `scripts/data/` | Download (`download.ts`) and build (`build.ts`) of the food database from the official files |
| `src/shared/` | Logic shared by the app, build and tests: nutrients, search, portions, parsing, quality checks, targets |
| `src/app/` | The app: Preact screens, IndexedDB storage, the SQLite worker |
| `tests/` | Accuracy tests and the independent reference-value script |
| `RESEARCH.md` | Which databases and tools were chosen, and why |

## Credits and licenses

The **About** screen in the app lists every source with its license and the required credit:
- Health Canada CNF: Open Government Licence – Canada.
- USDA FoodData Central: public domain.
- Open Food Facts: ODbL. Contains data from Open Food Facts, available under the Open Database License.
- Software: SQLite, ZXing-C++, Tesseract and others, under their own open-source licenses.

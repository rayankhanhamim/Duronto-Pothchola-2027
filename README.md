# Duronto Pothchola 2027 — Timing, Live Leaderboard & E-Certificate System

A **100% free, real-time, Modern Minimalist** web app for running a **3 km & 6 km marathon** without RFID hardware.

Built with **React + Vite + Tailwind CSS + Supabase (Free Tier)** and deployable free to **Vercel** or **Cloudflare Pages**.

---

## Table of Contents

1. [What This System Includes](#1-what-this-system-includes)
2. [How Time, Rank & Pace Work (Important)](#2-how-time-rank--pace-work-important)
3. [Step-by-Step Setup (Every Detail)](#3-step-by-step-setup-every-detail)
   - [Step 1: Create Your Free Supabase Project](#step-1-create-your-free-supabase-project)
   - [Step 2: Run the Database SQL Script](#step-2-run-the-database-sql-script)
   - [Step 3: Create Your Admin Login Account](#step-3-create-your-admin-login-account)
   - [Step 4: Verify Storage Bucket & Realtime](#step-4-verify-storage-bucket--realtime)
   - [Step 5: Get Your Supabase URL & Anon Key](#step-5-get-your-supabase-url--anon-key)
   - [Step 6: Run the App Locally](#step-6-run-the-app-locally)
4. [First-Time Admin Configuration](#4-first-time-admin-configuration)
   - [Branding & Theme (Hex Codes, Logo & Header)](#branding--theme-hex-codes-logo--header)
   - [Importing Runners (2 Separate Category Boxes + Single Form)](#importing-runners-2-separate-category-boxes--single-form)
   - [Uploading Your Blank Canva Certificate & Drag-and-Drop Setup](#uploading-your-blank-canva-certificate--drag-and-drop-setup)
   - [Creating 3K & 6K Volunteer Checker Links](#creating-3k--6k-volunteer-checker-links)
5. [Testing Before Race Day (Including Offline Airplane Mode Test)](#5-testing-before-race-day-including-offline-airplane-mode-test)
6. [Deploying Free Online (Vercel or Cloudflare Pages)](#6-deploying-free-online-vercel-or-cloudflare-pages)
   - [Option A: Vercel (Recommended)](#option-a-vercel-recommended)
   - [Option B: Cloudflare Pages](#option-b-cloudflare-pages)
7. [Race-Day Complete Workflow](#7-race-day-complete-workflow)
8. [Exporting Results to Google Sheets / Excel](#8-exporting-results-to-google-sheets--excel)
9. [Security & Privacy Explanation](#9-security--privacy-explanation)
10. [Project File Structure](#10-project-file-structure)
11. [Troubleshooting & FAQ](#11-troubleshooting--faq)

---

## 1. What This System Includes

| Route | Who Uses It | Purpose |
| :--- | :--- | :--- |
| `/` | Everyone | Modern Minimalist landing hub with quick links to Results, Certificate Portal, and Admin. |
| `/results` | Runners & Public | **Live Leaderboard** with separate **3 KM** and **6 KM** tabs, search by name/bib, Rank, Finish Time (in minutes), and Avg Pace. Updates **instantly** via Supabase Realtime. |
| `/certificate` | Runners | Private **E-Certificate Portal**. Verifies **Bib Number + last 4 digits of WhatsApp**. Allows runners to edit **only their own Name spelling** (Bib & Finish Time stay locked) and download **PNG (high-res)** or **PDF (print-ready)**. |
| `/checker?cat=3k&token=...` | Volunteers (Phones) | One-handed **Big Touch Keypad** supporting **3, 4, or 5+ digit bibs**. Saves every tap **silently to phone `localStorage` first** (zero permission popups!) and auto-syncs to Supabase. |
| `/admin` | You (Admin Login) | 6-tab control panel: **Race Timers**, **Runners**, **Checkers**, **Finish Logs**, **Certificate Designer**, and **Branding & Theme**. |

### Key Highlights
- **100% Free**: Runs entirely on Supabase Free Tier + Vercel/Cloudflare Pages Free Tier.
- **No RFID needed**: Volunteers tap a runner's bib number on a phone keypad.
- **No duplicate guard on finish logs**: Checkers and admin manage duplicates freely (Admin highlights duplicates with a `Dup` badge so they are easy to clean up if needed).
- **Flexible Bib Numbers**: Supports **3-digit, 4-digit, or 5-digit+** bibs (stored as `text`, so leading zeros like `00123` are preserved).
- **Global Branding from Admin**: Edit **Main Header Text**, **Logo**, **Main Color (hex code)**, and **Brand Color (hex code)** live across all pages.
- **No Google Sheet link required**: Built-in sample CSV downloads and one-click **Export CSV (Sheets)** work directly with Google Sheets and Excel.

---

## 2. How Time, Rank & Pace Work (Important)

- **Finish Time is always displayed as elapsed duration in minutes — NEVER clock time.**
  - Example: If 3K starts at `06:00:00 AM` and Runner #105 finishes at `06:24:15 AM`, the app shows **`24:15 min`** (or `24:15` or `24 min 15 sec`, selectable in Admin → Certificate).
  - Runs over 60 minutes stay in minutes (e.g., `65:12 min`).
- **Why Editable Start Times work automatically:**
  - The database stores exact timestamps (`races.start_time` and `finish_logs.finish_timestamp`).
  - If the race started before you clicked **Start Race Now**, open **Admin → Race Timers**, type the actual past start time, and click **Save**.
  - Every runner's **Finish Time**, **Rank**, **Avg Pace**, and **E-Certificate** recalculates instantly!
- **Average Pace formula:** `elapsed_seconds ÷ distance_km` (3 km for `3k`, 6 km for `6k`), shown as `MM:SS /km`.
- **Rank:** Sorted fastest-to-slowest **separately** for `3K` and `6K`.
- **Duplicate logs:** If two volunteers log the same bib number, **both** raw entries remain in **Admin → Finish Logs**. On the public Leaderboard (`/results`) and Certificate Portal (`/certificate`), the system automatically picks the **earliest logged finish** for that runner until you delete any extra entry.
- **Clock drift protection:** When a volunteer opens their `/checker` link online before the race, the page calculates the difference between the phone's clock and Supabase's server clock (`get_server_time` / `validate_checker`) and applies that offset automatically to every tap.

---

## 3. Step-by-Step Setup (Every Detail)

### Prerequisites
- A free [Supabase](https://supabase.com) account
- **Node.js 18+** installed on your computer (check by running `node -v` in a terminal)
- A free [GitHub](https://github.com) account (only needed for deploying online)
- A free [Vercel](https://vercel.com) or [Cloudflare Pages](https://pages.cloudflare.com) account

---

### Step 1: Create Your Free Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and sign in.
2. Click **New Project**.
3. Choose your organization and fill in:
   - **Name**: e.g., `marathon-2026`
   - **Database Password**: create a strong password and save it somewhere safe.
   - **Region**: pick the region closest to your event location (faster live updates!).
   - **Plan**: **Free**.
4. Click **Create new project** and wait ~1–2 minutes until it finishes provisioning.

---

### Step 2: Run the Database SQL Script
1. In your Supabase project sidebar, click **SQL Editor**.
2. Click **New Query**.
3. Open the file `supabase_schema.sql` from this project folder.
4. Select **ALL** text (`Ctrl+A` / `Cmd+A`), copy it, and paste it into the Supabase SQL Editor.
5. Click **Run** (or press `Ctrl+Enter` / `Cmd+Enter`).
6. You should see **`Success. No rows returned`**.

What this single SQL script creates for you automatically:
- **6 tables**: `races`, `runners`, `checkers`, `finish_logs`, `certificate_settings`, `site_settings`
- **Default rows**: `3k` (3 km) and `6k` (6 km) races, default certificate settings, default site branding settings
- **1 secure public view**: `public_results` (calculates Rank, Finish Time, Avg Pace — **never exposes WhatsApp numbers**)
- **5 RPC functions**: `get_server_time`, `validate_checker`, `log_finish`, `verify_certificate`, `update_runner_name_by_cert`
- **Row Level Security (RLS)** policies protecting all private data
- **Public Storage bucket**: `marathon-assets` (for your Canva certificate background & site logo)
- **Realtime subscriptions** enabled for `finish_logs`, `races`, `site_settings`, and `certificate_settings`

> You can safely re-run `supabase_schema.sql` again if needed without losing existing data or duplicating rows.

---

### Step 3: Create Your Admin Login Account
The `/admin` page is locked behind Supabase Auth so only you can edit race times, runners, checkers, certificates, and branding.

1. In Supabase sidebar, go to **Authentication → Users**.
2. Click **Add user → Create new user**.
3. Enter your **Email** and a strong **Password**.
4. Check **Auto Confirm User** (so you don't need to click a confirmation email).
5. Click **Create user**.

*(Optional security tip)*: If you don't want anyone else signing up, go to **Authentication → Providers → Email** and turn off **Allow new users to sign up**.

---

### Step 4: Verify Storage Bucket & Realtime
`supabase_schema.sql` configures both automatically, so just double-check:
1. **Storage**: Sidebar → **Storage**. Confirm you see a bucket named **`marathon-assets`** marked **Public**.
2. **Realtime**: Sidebar → **Database → Publications → `supabase_realtime`**. Confirm **`finish_logs`**, **`races`**, **`site_settings`**, and **`certificate_settings`** are toggled **ON**.

---

### Step 5: Get Your Supabase URL & Anon Key
1. In Supabase sidebar, go to **Settings → API** (or **Project Settings → API**).
2. Copy:
   - **Project URL** (looks like `https://abcdefghijklm.supabase.co`)
   - **`anon` `public` key** (a long string starting with `eyJ...`)
   - *(NEVER use or share the `service_role` secret key in the frontend!)*

---

### Step 6: Run the App Locally
1. Open your terminal inside this project folder (`marathon-app`):
   ```bash
   cd marathon-app
   ```
2. Install packages (if not already installed):
   ```bash
   npm install
   ```
3. Create your `.env` file by copying `.env.example`:
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*
4. Open `.env` in any text editor and paste your two real values:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_ACTUAL_ANON_PUBLIC_KEY
   ```
5. Start the development server:
   ```bash
   npm run dev
   ```
6. Open the link printed in your terminal (usually `http://localhost:5173`).
   - To also test from your phone on the same Wi-Fi, open the **Network** URL shown by Vite (e.g., `http://192.168.1.X:5173`).

---

## 4. First-Time Admin Configuration

Go to **`/admin`** and sign in with the email & password from Step 3.

### Branding & Theme (Hex Codes, Logo & Header)
1. Click the **Branding** tab.
2. Edit:
   - **Main Header Text**: e.g., `Duronto Pothchola 2027`
   - **Logo**: upload a PNG, JPG, or SVG (square or transparent PNG works best)
   - **Main Color (Hex Code)**: e.g., `#111827` (must be a 6-digit hex code like `#RRGGBB`)
   - **Brand / Accent Color (Hex Code)**: e.g., `#2563EB`
3. Check the live mini preview on the right.
4. Click **Save Branding for All Pages**.
5. Every page (`/`, `/results`, `/certificate`, `/checker`, `/admin`) updates immediately via Realtime!

---

### Importing Runners (2 Separate Category Boxes + Single Form)
1. Click the **Runners** tab.
2. You have **two separate bulk boxes** — no `category` column needed:
   - **3K Bulk Runner Box** (automatically sets every imported row to `3k`)
   - **6K Bulk Runner Box** (automatically sets every imported row to `6k`)
3. Prepare your list with 3 columns:
   ```text
   bib_number, full_name, whatsapp_number
   101, Rahim Uddin, 01711004821
   1024, Nusrat Jahan, 01822009134
   00542, Karim Ahmed, 01933007712
   ```
   - Click **Sample CSV** inside either box to download a ready-made template.
   - You can **upload a `.csv` file**, **paste directly from Google Sheets/Excel** (tabs or commas both work!), or type manually.
   - Header rows containing the word `bib` are skipped automatically.
   - Re-importing an existing bib number **updates** that runner safely (upsert by `bib_number`).
4. Click **Import X to 3K** / **Import X to 6K**.
5. To add just one late runner, use the separate **Add Single Runner** form directly below the two boxes.
6. Use the search bar and edit/trash buttons in the table below to fix any runner details anytime.

---

### Uploading Your Blank Canva Certificate & Drag-and-Drop Setup
1. **In Canva:**
   - Design your certificate normally.
   - **Remove / leave blank** the spots where **Runner Name**, **Bib Number**, and **Finish Time** should go.
   - Export as **PNG** (recommended) or **JPG** (high resolution, e.g., A4 Landscape `3508 × 2480` or `2000 × 1414` works great).
2. **In Admin → Certificate tab:**
   - Click **Upload Canva PNG/JPG** and select your exported file.
   - You will see 3 draggable labels right on top of your image:
     - `Rahim Uddin` (Runner Name)
     - `BIB #1024` (Bib Number)
     - `24:15 min` (Finish Time)
   - **Drag each label** onto the exact spot you want.
   - Click a label to open its properties on the right:
     - **Font Family** (`Montserrat`, `Poppins`, `Inter`, `Playfair Display`, `Georgia`)
     - **Font Size** slider
     - **Font Weight** (`Medium`, `SemiBold`, `Bold`, `ExtraBold`)
     - **Text Color (Hex Code)** — paste exact `#RRGGBB` or use the synced swatch
     - **Alignment** (`Left`, `Center`, `Right`)
     - **Prefix** (e.g., `BIB #`, `Time: `, or leave blank)
     - **X / Y Position (%)** for pixel-exact fine-tuning
   - Choose your **Finish Time Format**:
     - `24:15 min` *(recommended default)*
     - `24:15`
     - `24 min 15 sec`
   - Optional checkbox: **Allow runners to save name spelling edits to database**
     - **Unchecked (safer default):** runners can fix spelling on their downloaded PNG/PDF without changing your database.
     - **Checked:** runners can click *"Save corrected spelling to list"* to update their own `full_name` in Supabase.
   - Click **High-Res Preview** to test with any sample name, bib, and elapsed seconds.
   - Click **Save Layout**.

---

### Creating 3K & 6K Volunteer Checker Links
1. Click the **Checkers** tab.
2. Enter the volunteer's name/label (e.g., `Tanvir (3K Gate A)`), choose **3 KM Link** or **6 KM Link**, and click **Create Checker Link**.
3. Repeat for as many volunteers as you need (4, 6, 10 — unlimited!).
4. Each checker gets a **unique URL**, e.g.:
   - `https://yourdomain.com/checker?cat=3k&token=Ab3x9K2pLm`
   - `https://yourdomain.com/checker?cat=6k&token=Q7m4L1zRnp`
5. Click **Copy** or **Share via WhatsApp →**.
6. You can share one link with multiple people (it works fine!), or give each volunteer their own link so you know who recorded every entry and can click **Turn Off** on any individual link later.

---

## 5. Testing Before Race Day (Including Offline Airplane Mode Test)

Do this 10-minute rehearsal before race day:

1. **Test Runner Import:** Add 2–3 test runners to `3K` and 2–3 to `6K` (include a 3-digit bib like `101`, a 4-digit bib like `1024`, and a 5-digit bib like `10005`).
2. **Test Timers:** In **Admin → Race Timers**, start `3K` and `6K` (or set a start time 20 minutes in the past so test finishers immediately show realistic elapsed minutes like `20:15 min`!).
3. **Test Checkers & Live Leaderboard:**
   - Open `/results` on your laptop.
   - Open a `3K` checker link on your phone.
   - Tap `101` → **LOG**. Watch it appear **instantly** on `/results` with Rank `1`, elapsed minutes, and Avg Pace — no refresh needed!
4. **Test Offline Auto-Backup (Airplane Mode):**
   - While the checker page is open on your phone, turn **ON Airplane Mode** (Wi-Fi & Mobile Data OFF).
   - Tap `1024` → **LOG**, then `10005` → **LOG**.
   - Notice: **zero permission popup**, status badge turns amber **`Pending (2)`**, taps are saved safely inside phone `localStorage`.
   - Turn **OFF Airplane Mode**. Within 5 seconds (or tap the amber badge), the phone auto-syncs both taps to Supabase, turns green **`Synced`**, and both runners pop onto `/results` with their **exact original tap times**!
5. **Test Editing a Past Start Time:**
   - In **Admin → Race Timers**, shift the `3K` start time 2 minutes earlier and click **Save**.
   - Confirm every 3K runner's finish time on `/results` automatically increases by `02:00 min`.
6. **Test Certificate Portal:**
   - Open `/certificate`.
   - Enter a test Bib + last 4 digits of its WhatsApp number.
   - Confirm wrong last-4 digits are **rejected**.
   - With correct details, edit the runner's name, verify Bib & Finish Time are locked, and download both **PNG** and **PDF**.
7. **Clean up test data before race day:**
   - In **Admin → Finish Logs**, delete test logs.
   - In **Admin → Race Timers**, click **Clear** on `3K` and `6K`.
   - Delete test runners if they aren't real participants.

---

## 6. Deploying Free Online (Vercel or Cloudflare Pages)

First, push this `marathon-app` folder to a GitHub repository:
```bash
git init
git add .
git commit -m "Initial marathon timing & certificate app"
# Create a new repo on github.com, then:
git remote add origin https://github.com/YOUR_USERNAME/marathon-app.git
git branch -M main
git push -u origin main
```
*(`.gitignore` already excludes `.env` and `node_modules`, so your keys stay out of GitHub.)*

### Option A: Vercel (Recommended)
1. Go to [https://vercel.com](https://vercel.com) → **Add New → Project**.
2. Import your `marathon-app` GitHub repository.
3. Framework Preset is auto-detected as **Vite** (Build command: `npm run build`, Output directory: `dist`).
4. Expand **Environment Variables** and add both:
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase `anon` `public` key
5. Click **Deploy**.
6. Wait ~60 seconds. You'll get a free HTTPS link like `https://marathon-app.vercel.app`.
   *(SPA routing is already configured via `vercel.json`, so refreshing `/admin`, `/results`, `/certificate`, or `/checker` always works!)*

### Option B: Cloudflare Pages
1. Go to [https://dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git**.
2. Select your `marathon-app` repository.
3. Set Build command: `npm run build`, Output directory: `dist`.
4. Under **Environment variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Click **Save and Deploy**.
   *(SPA routing is already configured via `public/_redirects`.)*

---

## 7. Race-Day Complete Workflow

### Before Start (Morning Checklist)
- [ ] Final runner lists imported into **3K** and **6K** boxes.
- [ ] Blank Canva certificate uploaded & positions verified in **High-Res Preview**.
- [ ] Site **Branding** (logo, header text, hex colors) saved.
- [ ] Separate **3K** and **6K** checker links sent to volunteers on WhatsApp.
- [ ] **Every volunteer opens their link ONCE while connected to internet** (this loads the app and caches checker info + server clock offset).
- [ ] Volunteers turn phone screen timeout higher (e.g., 5–10 minutes) and bring a power bank.
- [ ] Set up cones/tape to make a single-file **finish funnel/chute**.
- [ ] Assign **1 backup volunteer to record a continuous phone video** at the finish line (great safety net during a rush).

### During the Race
- [ ] When **3K** starts → tap **Start Race Now** in Admin → Race Timers *(or enter the exact past start time if the whistle blew earlier)*.
- [ ] When **6K** starts → tap **Start Race Now** on the 6K card *(independent timer!)*.
- [ ] Volunteers type each finisher's bib number on the big keypad and tap **LOG**.
  - Works offline automatically with zero popups if mobile data drops!
- [ ] Project or share `/results` for live race updates.

### After the Race
- [ ] Confirm all volunteer phones show green **`Synced`** (no `Pending` count left).
- [ ] Check **Admin → Finish Logs**:
  - Fix or remove any duplicate (`Dup`) or typo entries.
  - Add any missed runner using **Add Manual Finish Time**.
- [ ] Click **Export CSV (Sheets)** in Admin to save a permanent spreadsheet backup.
- [ ] Share the public **`/results`** and **`/certificate`** links with all runners!

---

## 8. Exporting Results to Google Sheets / Excel

You **do not** need to connect or share any Google Sheet link with this app:
1. Click **Export CSV (Sheets)** at the top of `/admin`.
2. A file named `marathon-results-YYYY-MM-DD.csv` downloads instantly with:
   `Category | Rank | Bib Number | Full Name | Finish Time | Elapsed Seconds | Avg Pace | WhatsApp Number`
3. Open [Google Sheets](https://sheets.google.com) → **File → Import → Upload** → drop the CSV file in (or double-click to open directly in Excel).

---

## 9. Security & Privacy Explanation

- **WhatsApp numbers stay private:** `public.runners` has Row Level Security (RLS) restricting direct reads to authenticated Admins only. The public Leaderboard reads `public_results`, which excludes `whatsapp_number` completely.
- **No snooping other runners' certificates:** `/certificate` calls the `verify_certificate(p_bib, p_last4)` RPC, which only returns data for that exact runner if **both** Bib Number **and** last 4 WhatsApp digits match.
- **Volunteer links don't need logins:** Checkers call `log_finish(p_token, p_bib, p_timestamp, p_event_id)` which checks that the token exists and `is_active = true`. Disabling a checker in Admin immediately stops that link from submitting new logs.
- **Admin login:** Only users created inside **Supabase Auth** can access `/admin` tables, edit start times, view WhatsApp numbers, or upload images to Storage.

---

## 10. Project File Structure

```text
marathon-app/
├── supabase_schema.sql          # Single SQL script to run in Supabase SQL Editor
├── .env.example                 # Template for Supabase URL & Anon Key
├── vercel.json                  # SPA route rewrites for Vercel
├── public/_redirects            # SPA route rewrites for Cloudflare Pages
├── package.json
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
├── index.html                   # Loads Google Fonts (Inter, Montserrat, Poppins, Playfair)
├── src/
│   ├── main.jsx
│   ├── App.jsx                  # Routes: /, /results, /certificate, /checker, /admin
│   ├── index.css                # Tailwind + dynamic CSS brand variables
│   ├── context/
│   │   └── BrandContext.jsx     # Live global logo, header text & hex colors
│   ├── lib/
│   │   ├── supabase.js          # Supabase client setup
│   │   ├── timeUtils.js         # Elapsed minutes, pace, CSV & hex helpers
│   │   ├── offlineQueue.js      # Silent localStorage queue (zero permissions)
│   │   └── certificateCanvas.js # Draws Canva image + text + PNG/PDF downloads
│   ├── components/
│   │   ├── SiteHeader.jsx       # Shared minimalist header with live brand & logo
│   │   ├── HexColorInput.jsx    # Exact #RRGGBB hex input + synced color swatch
│   │   ├── BigKeypad.jsx        # Fast touch keypad (3, 4, 5+ digit bibs)
│   │   └── CertDesigner.jsx     # Drag-and-drop certificate field editor
│   └── pages/
│       ├── Home.jsx             # Landing hub
│       ├── Results.jsx          # Live 3K & 6K Leaderboard (Supabase Realtime)
│       ├── Certificate.jsx      # Private verification + Name edit + PNG/PDF export
│       ├── Checker.jsx          # Volunteer phone page + offline auto-sync
│       └── Admin.jsx            # 6-tab Admin Dashboard
└── README.md
```

---

## 11. Troubleshooting & FAQ

**Q: The page says "Setup required: Add your Supabase URL and Anon Key".**
- Make sure your file is named `.env` (not `.env.txt` or `.env.example`), placed right next to `package.json`, contains the real values, and restart `npm run dev`. On Vercel/Cloudflare, redeploy after adding environment variables.

**Q: I uploaded my Canva image, and the downloaded certificate is blank or throws a CORS error.**
- Confirm the `marathon-assets` bucket in Supabase Storage is set to **Public** (Step 4). Uploading through the Admin Panel automatically stores it on Supabase's CORS-friendly CDN.

**Q: Live Leaderboard doesn't update without refreshing.**
- Check Supabase → **Database → Publications → `supabase_realtime`** and ensure `finish_logs` and `races` are toggled **ON**.

**Q: A volunteer gets "Invalid checker link" or "Turned off".**
- Verify they copied the full URL including `?cat=...&token=...` and that the checker is **Active** (not Disabled) in **Admin → Checkers**.

**Q: Can I test without touching real data?**
- Yes! Use dummy runners/bibs (e.g., `9901`, `9902`), test everything including Airplane Mode, then delete them in **Admin → Runners** and **Admin → Finish Logs**.

**Q: What if two volunteers accidentally log the same runner's bib?**
- Both logs are saved cleanly (no duplicate blocker). In **Admin → Finish Logs**, both show a **`Dup`** badge so you can inspect the timestamps and delete whichever entry you don't need. Meanwhile, the public Leaderboard automatically shows the runner's earliest finish time.

**Q: My Supabase free project paused after inactivity.**
- Supabase pauses free projects after 7 days of zero traffic. Simply open your Supabase dashboard a couple of days before the marathon and click **Restore project** — all your tables, settings, and images remain intact!
# marathon-2027

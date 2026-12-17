# Dukan Saathi — Deployment, Free-Tier Limits, Backups & Week-1 Rollout Guide

---

## 1. Deploy to Vercel (Free Tier) + Supabase (Free Tier)

### A. Prepare Supabase (Backend)
1. Open your Supabase project (`azktpjdlizdrhgwzpkgp`) → **SQL Editor**.
2. Run all 4 migrations in order (skip any you already ran):
   1. `supabase/migrations/20261217000000_init_dukan_saathi.sql`
   2. `supabase/migrations/20261217000100_stock_guard_and_member_names.sql`
   3. `supabase/migrations/20261217000200_khata_view_audit_and_quicksale.sql`
   4. `supabase/migrations/20261217000300_idempotency_and_error_logs.sql`
   5. `supabase/migrations/20261217000400_bakery_dates_and_prefs.sql`
3. Go to **Authentication → Providers → Email**:
   - Turn **OFF** "Confirm email" if you want staff/family to sign up and join immediately without opening an inbox link.

### B. Deploy Frontend on Vercel (Free Tier)
1. Push your repository to GitHub (make sure `.env.local` stays gitignored; it will NOT be committed).
2. Go to [https://vercel.com/new](https://vercel.com/new) and import your GitHub repo.
3. Framework Preset: **Next.js** (Vercel detects `npm run build` which runs `next build --webpack`).
4. Add **Environment Variables** in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://azktpjdlizdrhgwzpkgp.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = `sb_publishable_u62YqufE6UUquKl2g3gMaw_Ije4nxrm`
5. Click **Deploy**. You will get a live HTTPS URL like `https://dukan-saathi.vercel.app`.

### C. Set Supabase Auth Redirect URLs (Important!)
1. In Supabase Dashboard → **Authentication → URL Configuration**:
   - **Site URL**: `https://your-app.vercel.app`
   - **Redirect URLs**: Add:
     - `https://your-app.vercel.app/**`
     - `http://localhost:3000/**` (for local testing)
2. Click **Save**.

### D. Add a Custom Domain (Optional)
1. In Vercel → **Project Settings → Domains**, enter e.g. `dukansaathi.in`.
2. Add the `A` / `CNAME` DNS record shown by Vercel in your domain registrar (GoDaddy, Namecheap, Cloudflare, etc.).
3. Once SSL is active, update **Site URL** and **Redirect URLs** in Supabase **Authentication → URL Configuration** to your custom domain (`https://dukansaathi.in/**`).

---

## 2. Supabase Free Tier Limits & When to Upgrade

Supabase Free Tier currently includes:
- **Database space**: `500 MB` (thousands of items + tens of thousands of stock/khata entries take only ~5–20 MB).
- **Auth Monthly Active Users**: `50,000 MAU` (a shop uses ~2–10 accounts).
- **Realtime**: `200` concurrent connections & `2 million` messages/month (2–5 shop phones is tiny).
- **Egress / Bandwidth**: `2 GB`–`5 GB`/month (text/JSON queries are very small).
- **Important Free Tier rule**: **Projects pause after 7 days of zero API activity!**
  - In a daily-open Indian kirana/bakery shop, phones open the app every day so it stays awake naturally. Even if the shop closes for a 1-week holiday, our **Weekly Automatic Backup** workflow pings the DB once a week too!

**When you need to upgrade to Supabase Pro (\$25/month)**:
- You run multiple shop branches with heavy product photos stored in Supabase Storage (>1 GB), or
- You want built-in **daily point-in-time automated backups** managed by Supabase, or
- You never want any pause risk if the app goes unused for >7 days.

---

## 3. Weekly Automatic Database Backup Setup

1. **Automated GitHub Actions Backup** (included at `.github/workflows/weekly-backup.yml`):
   - In your GitHub repo → **Settings → Secrets and variables → Actions**, add:
     - `NEXT_PUBLIC_SUPABASE_URL` = your Supabase URL
     - `SUPABASE_SERVICE_ROLE_KEY` = from Supabase **Settings → API → service_role secret**
   - Every Sunday night, GitHub Actions runs `npm run backup` (`scripts/backup.ts`) and stores a private 90-day backup artifact (`dukan-saathi-backup-YYYY-MM-DD.json`) inside your GitHub Actions tab!
2. **In-App Owner Manual Backup**:
   - Anytime from **सेटिंग (Settings) → बैकअप और डाउनलोड (Backup & Export)**, Chachu can download **Items (CSV)** and **Khata (CSV or Excel `.xlsx`)** directly onto his phone or WhatsApp it to himself.

---

## 4. Real-Shop Testing & Week-1 Rollout Checklist

### Setting Up Chachu's Real 50–100 Items
- [ ] Sign up on Chachu's phone as **Owner** and create the shop.
- [ ] Option 1: Tap **60 शुरूआती सामान डालें** to load 40 Kirana + 20 Bakery items, then edit prices/quantities to match Chachu's actual shop rates.
- [ ] Option 2 (Fastest for custom 50–100 items): In **Settings → Import Items**, tap **Download Template**, fill `name_hi, name_en, category, unit, price, quantity` in Excel/Google Sheets, upload, check the preview for 0 errors, and tap **Import**.

### Adding Staff & Testing 2–3 Phones Simultaneously
- [ ] Copy the 6-character **Staff Join Code** from **Settings**.
- [ ] On Phone 2 (staff) and Phone 3 (family), open the Vercel HTTPS link → **Install app / Add to Home Screen** → create account → choose **Staff** → enter the 6-character code + name.
- [ ] Verify Staff phone **cannot** see the **खाता (Khata)** tab and **cannot** see Edit/Delete/Price buttons.
- [ ] Stand with Phone 1 (Owner) and Phone 2 (Staff) side by side:
  - [ ] Tap `- बिका` on Phone 2 → verify Phone 1 updates live in 1–2 seconds and Recent Activity shows Phone 2's name.
  - [ ] Turn Airplane Mode ON on Phone 2, sell 2 items, turn Airplane Mode OFF → verify it syncs automatically without duplicates.
- [ ] Enable **4-Digit Khata PIN** on Chachu's phone in Settings and verify Khata prompts for PIN.

### Week-1 Rollout Plan
- **Day 1 (Setup, 30 min)**: Load items & verify top 20 fast-moving prices (atta, oil, milk, bread, pav, khari). Install PWA on Chachu's phone + 1 staff phone.
- **Day 2–3 (Stock Practice)**: Keep paper register alongside; ask staff to tap `- बिका` for bread/milk/atta/oil & bakery wastage at night (`खराब / बासी`).
- **Day 4–5 (Khata Migration)**: Enter active regular customers and their current opening `उधार` balances into Khata. Test 1 WhatsApp reminder to a family member's number.
- **Day 6–7 (Owner Routine)**: Chachu checks the top **Shop Summary** card each evening: **Today's Sales Estimate**, **Reorder List → Send on WhatsApp** to supplier, **Daily Wastage**, and downloads 1 backup CSV/Excel to verify.

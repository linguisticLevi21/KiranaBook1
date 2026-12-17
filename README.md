# दुकान साथी — Dukan Saathi

A mobile-first, bilingual (**Hindi default + English**) Progressive Web App (PWA) built for a small Indian **Kirana (grocery) + Bakery** shop. Designed for one-hand mobile use with large buttons (`48px+`), high-contrast warm colors, and real-time sync across all owner & staff phones.

---

## Features

- **Real-Time Sync Across Phones**: Stock updates, new items, and Khata entries sync live via Supabase Realtime.
- **Role-Based Security (Supabase RLS)**:
  - **Owner (मालिक)**: Full access to Items (including prices), Stock Logs, Customer Khata (Udhar / Jama), Staff Join Code, and activating/pausing staff members.
  - **Staff (स्टाफ)**: Can view items, categories, and stock logs, and adjust stock quantities via the secure `adjust_stock` database function. Staff **cannot** change prices, delete items, or read/write Customers & Khata.
- **Hindi (Default) + English**: Toggle language anytime; preference persists on the phone.
- **Installable PWA**: Works like a native app on Android Chrome and iPhone Safari.
- **60 Starter Items**: Ready-to-load 40 common kirana items + 20 bakery items.

---

## Beginner Supabase Setup Guide

### Step 1: Open Your Supabase Project
1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard) and open your project (`azktpjdlizdrhgwzpkgp`).

### Step 2: Run the Database Migration (SQL)
1. In the left sidebar of Supabase, click **SQL Editor**.
2. Click **New query**.
3. Open [`supabase/migrations/20261217000000_init_dukan_saathi.sql`](supabase/migrations/20261217000000_init_dukan_saathi.sql) from this project, copy the entire file, and paste it into the SQL Editor.
4. Click **Run** (or press `Ctrl + Enter`).
   - This creates all 7 tables (`shops`, `shop_members`, `categories`, `items`, `stock_logs`, `customers`, `khata_entries`), Row Level Security policies, secure RPC functions (`adjust_stock`, `create_shop_with_owner`, `join_shop_by_code`, `regenerate_join_code`), and enables **Realtime**.

### Step 3: Make Sign-Up Easy for Non-Tech Users (Recommended)
1. In the left sidebar, go to **Authentication** → **Providers** → **Email**.
2. For easy testing and onboarding without email verification delays, you can turn **OFF** **Confirm email** (or leave it ON if you prefer users to click a confirmation link in their inbox).
3. Click **Save**.

### Step 4: Check Environment Variables
1. Copy `.env.example` to `.env.local` if you haven't already (`.env.local` is already configured with your project URL and publishable key):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://azktpjdlizdrhgwzpkgp.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_u62YqufE6UUquKl2g3gMaw_Ije4nxrm
   ```

### Step 5: Run the App Locally
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) (or use your computer's local IP like `http://192.168.x.x:3000` on your phone on the same Wi-Fi, or deploy to Vercel for HTTPS PWA install).

### Step 6: Seed 60 Kirana & Bakery Items
You can load the 60 starter items in **either** of two ways:
- **In the App (Easiest)**: Sign up as Owner, create your shop, and tap **"60 शुरूआती सामान डालें" (Load 60 Starter Items)** on the empty Items screen.
- **Via CLI Seed Script**:
  ```powershell
  $env:SEED_OWNER_EMAIL="chachu@example.com"
  $env:SEED_OWNER_PASSWORD="your-password"
  npm run seed
  ```
  *(Or set `SUPABASE_SERVICE_ROLE_KEY` and `SEED_SHOP_ID` in `.env.local` and run `npm run seed`.)*

---

## How Owner & Staff Join

1. **Owner**: Open the app → tap **नया खाता बनाएं (Create Account)** → enter email & password → tap **मैं दुकान का मालिक हूँ (I am the Shop Owner)** → enter Shop Name & your name. You'll receive a **6-character Staff Join Code** in **सेटिंग (Settings)**.
2. **Staff / Family**: Open the app on their phone → create an account with their email & password → tap **मैं स्टाफ / परिवार से हूँ (I am Staff / Family)** → enter the **6-character code** + their name.
3. **Pause Staff Anytime**: Owner goes to **सेटिंग (Settings)** → **दुकान की टीम (Shop Team)** → tap **बंद करें (Pause)** next to any staff member.

---

## Installing as a Phone App (PWA)

> Note: Production PWA service worker caching is enabled in production builds (`npm run build && npm start`, or when deployed to Vercel over HTTPS).

- **Android (Chrome)**: Open the deployed HTTPS URL → tap the `⋮` menu → **Install app** / **Add to Home screen**.
- **iPhone (Safari)**: Open the deployed HTTPS URL → tap the **Share** button → **Add to Home Screen**.

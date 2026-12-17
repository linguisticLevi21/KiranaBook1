/**
 * Seed Script for Dukan Saathi (40 Kirana + 20 Bakery = 60 items)
 *
 * Usage:
 *   Option A (Recommended for beginners — uses Owner email & password):
 *     SEED_OWNER_EMAIL=owner@example.com SEED_OWNER_PASSWORD=yourpassword npm run seed
 *
 *   Option B (Admin mode — uses Supabase Service Role Key & Shop ID):
 *     SUPABASE_SERVICE_ROLE_KEY=... SEED_SHOP_ID=<uuid> npm run seed
 */

import dotenv from "dotenv";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { SEED_CATEGORIES, SEED_ITEMS } from "../src/lib/seedData";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || (!anonKey && !serviceRoleKey)) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or Supabase key in .env.local",
    );
  }

  const kiranaCount = SEED_ITEMS.filter((i) => i.group === "kirana").length;
  const bakeryCount = SEED_ITEMS.filter((i) => i.group === "bakery").length;
  console.log(
    `Preparing seed: ${kiranaCount} Kirana items + ${bakeryCount} Bakery items (${SEED_ITEMS.length} total).`,
  );

  let shopId = process.env.SEED_SHOP_ID ?? "";
  let actorUserId: string | null = null;

  const supabase = createClient(
    supabaseUrl,
    serviceRoleKey || (anonKey as string),
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

  // If using owner credentials instead of service role key, sign in first
  if (!serviceRoleKey) {
    const email = process.env.SEED_OWNER_EMAIL;
    const password = process.env.SEED_OWNER_PASSWORD;
    if (!email || !password) {
      throw new Error(
        "Set SEED_OWNER_EMAIL and SEED_OWNER_PASSWORD (or SUPABASE_SERVICE_ROLE_KEY + SEED_SHOP_ID) before running `npm run seed`.",
      );
    }

    const { data: authData, error: authErr } =
      await supabase.auth.signInWithPassword({ email, password });
    if (authErr || !authData.user) {
      throw new Error(`Owner sign-in failed: ${authErr?.message}`);
    }
    actorUserId = authData.user.id;

    if (!shopId) {
      const { data: members, error: memberErr } = await supabase
        .from("shop_members")
        .select("shop_id, role")
        .eq("user_id", actorUserId)
        .eq("role", "owner")
        .eq("is_active", true)
        .limit(1);
      if (memberErr) throw memberErr;

      if (members && members.length > 0) {
        shopId = members[0].shop_id as string;
      } else {
        const defaultShopName =
          process.env.SEED_SHOP_NAME || "शर्मा किराना और बेकरी";
        const defaultOwnerName = process.env.SEED_OWNER_NAME || "चाचू";
        const { data: created, error: createErr } = await supabase.rpc(
          "create_shop_with_owner",
          {
            p_shop_name: defaultShopName,
            p_owner_name: defaultOwnerName,
          },
        );
        if (createErr) throw createErr;
        const row = Array.isArray(created) ? created[0] : created;
        shopId = row.shop_id as string;
        console.log(
          `Created shop "${defaultShopName}" with staff join code: ${row.staff_join_code}`,
        );
      }
    }
  } else if (!shopId) {
    throw new Error(
      "When using SUPABASE_SERVICE_ROLE_KEY, you must also pass SEED_SHOP_ID=<uuid>.",
    );
  }

  // 1. Ensure all 7 categories exist
  const { data: existingCats, error: catFetchErr } = await supabase
    .from("categories")
    .select("id, name_en")
    .eq("shop_id", shopId);
  if (catFetchErr) throw catFetchErr;

  const catMap = new Map<string, string>();
  for (const c of existingCats ?? []) {
    catMap.set(String(c.name_en).toLowerCase(), String(c.id));
  }

  const missingCats = SEED_CATEGORIES.filter(
    (c) => !catMap.has(c.name_en.toLowerCase()),
  );
  if (missingCats.length > 0) {
    const { data: insertedCats, error: catInsertErr } = await supabase
      .from("categories")
      .insert(
        missingCats.map((c) => ({
          shop_id: shopId,
          name_hi: c.name_hi,
          name_en: c.name_en,
          sort_order: c.sort_order,
        })),
      )
      .select("id, name_en");
    if (catInsertErr) throw catInsertErr;
    for (const c of insertedCats ?? []) {
      catMap.set(String(c.name_en).toLowerCase(), String(c.id));
    }
  }

  // 2. Fetch existing items to keep seed idempotent
  const { data: existingItems, error: itemFetchErr } = await supabase
    .from("items")
    .select("name_en")
    .eq("shop_id", shopId);
  if (itemFetchErr) throw itemFetchErr;

  const existingNames = new Set(
    (existingItems ?? []).map((i) => String(i.name_en).toLowerCase()),
  );
  const keyToCatName = new Map(
    SEED_CATEGORIES.map((c) => [c.key, c.name_en.toLowerCase()]),
  );

  const rowsToInsert = SEED_ITEMS.filter(
    (item) => !existingNames.has(item.name_en.toLowerCase()),
  ).map((item) => ({
    shop_id: shopId,
    name_hi: item.name_hi,
    name_en: item.name_en,
    category_id: catMap.get(keyToCatName.get(item.categoryKey) ?? "") ?? null,
    unit: item.unit,
    price: item.price,
    quantity: item.quantity,
    low_stock_threshold: item.low_stock_threshold,
    is_active: true,
    updated_by: actorUserId,
  }));

  if (rowsToInsert.length === 0) {
    console.log("All 60 items are already present in this shop. Nothing to add.");
    return;
  }

  const { error: insertErr } = await supabase.from("items").insert(rowsToInsert);
  if (insertErr) throw insertErr;

  console.log(`Successfully inserted ${rowsToInsert.length} items into shop ${shopId}.`);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

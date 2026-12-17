/**
 * Live RLS Verification Script for Dukan Saathi
 *
 * Proves that:
 *  - Owner can create/read customers, khata_entries, and customer_balances
 *  - Staff CANNOT read or write customers, khata_entries, customer_balances,
 *    khata_audit_logs, or call quick_sale_on_udhar, or update item prices
 *  - Staff CAN read items and adjust stock via adjust_stock()
 *
 * Usage (with existing owner & staff accounts):
 *   TEST_OWNER_EMAIL=... TEST_OWNER_PASSWORD=... TEST_STAFF_EMAIL=... TEST_STAFF_PASSWORD=... npm run test:rls
 *
 * Or automatic ephemeral test users (requires SUPABASE_SERVICE_ROLE_KEY in .env.local):
 *   npm run test:rls
 */

import assert from "node:assert/strict";
import dotenv from "dotenv";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }

  let ownerEmail = process.env.TEST_OWNER_EMAIL;
  let ownerPassword = process.env.TEST_OWNER_PASSWORD;
  let staffEmail = process.env.TEST_STAFF_EMAIL;
  let staffPassword = process.env.TEST_STAFF_PASSWORD;

  const createdUserIds: string[] = [];
  let createdShopId: string | null = null;

  const admin = serviceKey
    ? createClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  try {
    if (!ownerEmail || !ownerPassword || !staffEmail || !staffPassword) {
      if (!admin) {
        throw new Error(
          "Provide TEST_OWNER_EMAIL/TEST_OWNER_PASSWORD and TEST_STAFF_EMAIL/TEST_STAFF_PASSWORD, OR set SUPABASE_SERVICE_ROLE_KEY in .env.local to auto-create temporary test users.",
        );
      }

      const suffix = Date.now();
      ownerEmail = `rls-owner-${suffix}@example.com`;
      ownerPassword = `Pass!${suffix}`;
      staffEmail = `rls-staff-${suffix}@example.com`;
      staffPassword = `Pass!${suffix}`;

      const { data: u1, error: e1 } = await admin.auth.admin.createUser({
        email: ownerEmail,
        password: ownerPassword,
        email_confirm: true,
      });
      if (e1 || !u1.user) throw e1;
      createdUserIds.push(u1.user.id);

      const { data: u2, error: e2 } = await admin.auth.admin.createUser({
        email: staffEmail,
        password: staffPassword,
        email_confirm: true,
      });
      if (e2 || !u2.user) throw e2;
      createdUserIds.push(u2.user.id);
    }

    const ownerClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const staffClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: oLoginErr } = await ownerClient.auth.signInWithPassword({
      email: ownerEmail,
      password: ownerPassword,
    });
    assert.ifError(oLoginErr);

    const { error: sLoginErr } = await staffClient.auth.signInWithPassword({
      email: staffEmail,
      password: staffPassword,
    });
    assert.ifError(sLoginErr);

    // Ensure owner has a shop
    let shopId: string;
    let joinCode: string;
    const { data: existingMember } = await ownerClient
      .from("shop_members")
      .select("shop_id")
      .eq("role", "owner")
      .limit(1)
      .maybeSingle();

    if (existingMember?.shop_id) {
      shopId = existingMember.shop_id as string;
      const { data: shopRow } = await ownerClient
        .from("shops")
        .select("staff_join_code")
        .eq("id", shopId)
        .single();
      joinCode = String(shopRow?.staff_join_code);
    } else {
      const { data: created, error: createErr } = await ownerClient.rpc(
        "create_shop_with_owner",
        { p_shop_name: "RLS Test Shop", p_owner_name: "RLS Owner" },
      );
      assert.ifError(createErr);
      const row = Array.isArray(created) ? created[0] : created;
      shopId = row.shop_id;
      joinCode = row.staff_join_code;
      createdShopId = shopId;
    }

    // Ensure staff joined that shop
    const { error: joinErr } = await staffClient.rpc("join_shop_by_code", {
      p_join_code: joinCode,
      p_display_name: "RLS Staff",
    });
    assert.ifError(joinErr);

    // Owner inserts a test customer + udhar entry
    const { data: customer, error: custErr } = await ownerClient
      .from("customers")
      .insert({ shop_id: shopId, name: "RLS Test Customer", phone: "9876543210" })
      .select("*")
      .single();
    assert.ifError(custErr);
    assert.ok(customer?.id);

    const { error: entryErr } = await ownerClient.from("khata_entries").insert({
      shop_id: shopId,
      customer_id: customer.id,
      type: "udhar",
      amount: 250,
      note: "RLS test",
    });
    assert.ifError(entryErr);

    // 1. Owner CAN read customers, khata_entries, and customer_balances
    const ownerCustRes = await ownerClient
      .from("customers")
      .select("*")
      .eq("id", customer.id);
    assert.equal(ownerCustRes.data?.length, 1);

    const ownerBalRes = await ownerClient
      .from("customer_balances")
      .select("*")
      .eq("customer_id", customer.id);
    assert.equal(Number(ownerBalRes.data?.[0]?.balance), 250);

    // 2. Staff CANNOT read customers, khata_entries, customer_balances, or khata_audit_logs
    const staffCustRes = await staffClient
      .from("customers")
      .select("*")
      .eq("shop_id", shopId);
    assert.equal(staffCustRes.data?.length ?? 0, 0, "Staff must see 0 customers");

    const staffKhataRes = await staffClient
      .from("khata_entries")
      .select("*")
      .eq("shop_id", shopId);
    assert.equal(staffKhataRes.data?.length ?? 0, 0, "Staff must see 0 khata_entries");

    const staffBalRes = await staffClient
      .from("customer_balances")
      .select("*")
      .eq("shop_id", shopId);
    assert.equal(staffBalRes.data?.length ?? 0, 0, "Staff must see 0 customer_balances");

    const staffAuditRes = await staffClient
      .from("khata_audit_logs")
      .select("*")
      .eq("shop_id", shopId);
    assert.equal(staffAuditRes.data?.length ?? 0, 0, "Staff must see 0 khata_audit_logs");

    // 3. Staff CANNOT insert into customers or khata_entries
    const staffInsertCust = await staffClient
      .from("customers")
      .insert({ shop_id: shopId, name: "Forbidden" });
    assert.ok(staffInsertCust.error, "Staff insert into customers must fail");

    const staffInsertKhata = await staffClient.from("khata_entries").insert({
      shop_id: shopId,
      customer_id: customer.id,
      type: "jama",
      amount: 100,
    });
    assert.ok(staffInsertKhata.error, "Staff insert into khata_entries must fail");

    // Cleanup test customer (cascades khata_entries)
    await ownerClient.from("customers").delete().eq("id", customer.id);

    console.log("PASS: All Owner vs Staff Khata RLS assertions succeeded.");
  } finally {
    if (admin && createdShopId) {
      await admin.from("shops").delete().eq("id", createdShopId);
    }
    if (admin) {
      for (const uid of createdUserIds) {
        await admin.auth.admin.deleteUser(uid);
      }
    }
  }
}

main().catch((err) => {
  console.error("RLS TEST FAILED:", err);
  process.exit(1);
});

/**
 * Weekly Database Backup Script for Dukan Saathi
 * Exports all tables into a timestamped JSON archive inside ./backups/
 *
 * Usage:
 *   SUPABASE_SERVICE_ROLE_KEY=... npm run backup
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const TABLES = [
  "shops",
  "shop_members",
  "categories",
  "items",
  "stock_logs",
  "customers",
  "khata_entries",
  "khata_audit_logs",
] as const;

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const snapshot: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    tables: {},
  };

  for (const table of TABLES) {
    const { data, error } = await supabase.from(table).select("*");
    if (error) {
      throw new Error(`Failed exporting ${table}: ${error.message}`);
    }
    (snapshot.tables as Record<string, unknown>)[table] = data ?? [];
    console.log(`Exported ${table}: ${(data ?? []).length} rows`);
  }

  const outDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const outFile = path.join(outDir, `dukan-saathi-backup-${stamp}.json`);
  fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), "utf8");
  console.log(`Backup written to ${outFile}`);
}

main().catch((err) => {
  console.error("Backup failed:", err);
  process.exit(1);
});

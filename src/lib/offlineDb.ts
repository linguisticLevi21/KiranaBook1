import type {
  Category,
  Customer,
  CustomerBalance,
  Item,
  KhataEntry,
  KhataEntryType,
  Shop,
  ShopMember,
  StockLog,
  StockReason,
} from "@/types/database";

const DB_NAME = "dukan_saathi_offline_v1";
const DB_VERSION = 1;
const STORE_CACHE = "shop_cache";
const STORE_QUEUE = "sync_queue";

export interface CachedShopSnapshot {
  key: string; // `shop:${shopId}` or `"latest"`
  userId: string;
  shop: Shop;
  membership: ShopMember;
  categories: Category[];
  items: Item[];
  stockLogs: StockLog[];
  memberNames: Record<string, string>;
  members: ShopMember[];
  customers: Customer[];
  customerBalances: CustomerBalance[];
  khataEntries: KhataEntry[];
  cachedAt: string;
}

export type OfflineMutation =
  | {
      seq?: number;
      idempotencyKey: string;
      shopId: string;
      userId: string;
      kind: "adjust_stock";
      createdAt: string;
      payload: {
        itemId: string;
        change: number;
        reason: StockReason;
        note?: string;
      };
    }
  | {
      seq?: number;
      idempotencyKey: string;
      shopId: string;
      userId: string;
      kind: "add_khata_entry";
      createdAt: string;
      payload: {
        customerId: string;
        type: KhataEntryType;
        amount: number;
        note?: string;
        entryDateIso?: string;
      };
    };

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          const store = db.createObjectStore(STORE_QUEUE, {
            keyPath: "seq",
            autoIncrement: true,
          });
          store.createIndex("by_shop", "shopId", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveShopCache(
  snapshot: Omit<CachedShopSnapshot, "key" | "cachedAt">,
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const cachedAt = new Date().toISOString();
  const byShop: CachedShopSnapshot = {
    ...snapshot,
    key: `shop:${snapshot.shop.id}`,
    cachedAt,
  };
  const latest: CachedShopSnapshot = {
    ...snapshot,
    key: "latest",
    cachedAt,
  };

  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_CACHE, "readwrite");
    const store = tx.objectStore(STORE_CACHE);
    store.put(byShop);
    store.put(latest);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function readShopCache(
  shopId?: string,
): Promise<CachedShopSnapshot | null> {
  const db = await openDb();
  if (!db) return null;
  const key = shopId ? `shop:${shopId}` : "latest";
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_CACHE, "readonly");
    const req = tx.objectStore(STORE_CACHE).get(key);
    req.onsuccess = () => resolve((req.result as CachedShopSnapshot) ?? null);
    req.onerror = () => resolve(null);
  });
}

export async function clearShopCache(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_CACHE, "readwrite");
    tx.objectStore(STORE_CACHE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function enqueueOfflineMutation(
  mutation: Omit<OfflineMutation, "seq">,
): Promise<number> {
  const db = await openDb();
  if (!db) return 0;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    const req = tx.objectStore(STORE_QUEUE).add(mutation);
    req.onsuccess = () => resolve(Number(req.result) || 0);
    req.onerror = () => resolve(0);
  });
}

export async function getOfflineQueue(
  shopId: string,
): Promise<OfflineMutation[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_QUEUE, "readonly");
    const index = tx.objectStore(STORE_QUEUE).index("by_shop");
    const req = index.getAll(IDBKeyRange.only(shopId));
    req.onsuccess = () => {
      const rows = (req.result as OfflineMutation[]) ?? [];
      rows.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
      resolve(rows);
    };
    req.onerror = () => resolve([]);
  });
}

export async function removeOfflineMutation(seq: number): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    tx.objectStore(STORE_QUEUE).delete(seq);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // RFC-4122 v4 fallback for older Android WebViews
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export type MemberRole = "owner" | "staff";

export type ItemUnit = "kg" | "g" | "piece" | "packet" | "dozen" | "litre";

export type StockReason = "sold" | "purchased" | "correction" | "wasted";

export type KhataEntryType = "udhar" | "jama";

export interface Shop {
  id: string;
  name: string;
  created_by: string;
  staff_join_code: string;
  created_at: string;
}

export interface ShopMember {
  id: string;
  shop_id: string;
  user_id: string;
  role: MemberRole;
  display_name: string;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  shop_id: string;
  name_hi: string;
  name_en: string;
  sort_order: number;
}

export interface Item {
  id: string;
  shop_id: string;
  name_hi: string;
  name_en: string;
  category_id: string | null;
  unit: ItemUnit;
  price: number;
  quantity: number;
  low_stock_threshold: number;
  is_active: boolean;
  photo_url: string | null;
  made_on?: string | null;
  sell_by_date?: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface StockLog {
  id: string;
  shop_id: string;
  item_id: string;
  change: number;
  reason: StockReason;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Customer {
  id: string;
  shop_id: string;
  name: string;
  phone: string | null;
  created_at: string;
}

export interface KhataEntry {
  id: string;
  shop_id: string;
  customer_id: string;
  type: KhataEntryType;
  amount: number;
  note: string | null;
  created_by: string | null;
  created_at: string;
  updated_at?: string | null;
  updated_by?: string | null;
}

export interface CustomerBalance {
  customer_id: string;
  shop_id: string;
  name: string;
  phone: string | null;
  created_at: string;
  total_udhar: number;
  total_jama: number;
  balance: number;
  last_entry_at: string | null;
}

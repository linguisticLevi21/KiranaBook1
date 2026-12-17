-- Dukan Saathi (दुकान साथी) Initial Schema, RLS Policies, RPCs, and Realtime Setup
-- Run this in Supabase SQL Editor or via `supabase db push`

-- Enable pgcrypto for gen_random_uuid if not already enabled
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  staff_join_code text NOT NULL UNIQUE CHECK (char_length(staff_join_code) = 6),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shop_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'staff')),
  display_name text NOT NULL CHECK (char_length(trim(display_name)) > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name_hi text NOT NULL CHECK (char_length(trim(name_hi)) > 0),
  name_en text NOT NULL CHECK (char_length(trim(name_en)) > 0),
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name_hi text NOT NULL CHECK (char_length(trim(name_hi)) > 0),
  name_en text NOT NULL CHECK (char_length(trim(name_en)) > 0),
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  unit text NOT NULL CHECK (unit IN ('kg', 'g', 'piece', 'packet', 'dozen', 'litre')),
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  quantity numeric(12, 3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  low_stock_threshold numeric(12, 3) NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  is_active boolean NOT NULL DEFAULT true,
  photo_url text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.stock_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  change numeric(12, 3) NOT NULL,
  reason text NOT NULL CHECK (reason IN ('sold', 'purchased', 'correction', 'wasted')),
  note text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.khata_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('udhar', 'jama')),
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  note text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. INDEXES FOR FAST MOBILE QUERIES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_shop_members_user_id ON public.shop_members(user_id);
CREATE INDEX IF NOT EXISTS idx_shop_members_shop_id ON public.shop_members(shop_id);
CREATE INDEX IF NOT EXISTS idx_categories_shop_id ON public.categories(shop_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_items_shop_id ON public.items(shop_id, is_active);
CREATE INDEX IF NOT EXISTS idx_items_category_id ON public.items(category_id);
CREATE INDEX IF NOT EXISTS idx_stock_logs_shop_item ON public.stock_logs(shop_id, item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_shop_id ON public.customers(shop_id, name);
CREATE INDEX IF NOT EXISTS idx_khata_entries_customer ON public.khata_entries(shop_id, customer_id, created_at DESC);

-- ============================================================================
-- 3. HELPER FUNCTIONS FOR RLS (SECURITY DEFINER TO AVOID POLICY RECURSION)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_shop_owner(p_shop_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.shop_members
    WHERE shop_id = p_shop_id
      AND user_id = auth.uid()
      AND role = 'owner'
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_shop_member(p_shop_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.shop_members
    WHERE shop_id = p_shop_id
      AND user_id = auth.uid()
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.generate_staff_join_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text := '';
  v_i integer;
  v_exists boolean := true;
BEGIN
  WHILE v_exists LOOP
    v_code := '';
    FOR v_i IN 1..6 LOOP
      v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::int, 1);
    END LOOP;
    SELECT EXISTS (SELECT 1 FROM public.shops WHERE staff_join_code = v_code) INTO v_exists;
  END LOOP;
  RETURN v_code;
END;
$$;

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.khata_entries ENABLE ROW LEVEL SECURITY;

-- SHOPS: active members (owner + staff) can view their own shop; owner can modify
CREATE POLICY "shops_select_member"
  ON public.shops FOR SELECT
  TO authenticated
  USING (public.is_active_shop_member(id));

CREATE POLICY "shops_insert_owner"
  ON public.shops FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "shops_update_owner"
  ON public.shops FOR UPDATE
  TO authenticated
  USING (public.is_shop_owner(id))
  WITH CHECK (public.is_shop_owner(id));

CREATE POLICY "shops_delete_owner"
  ON public.shops FOR DELETE
  TO authenticated
  USING (public.is_shop_owner(id));

-- SHOP_MEMBERS: users can view their own row; owners can view & manage all members of their shop
CREATE POLICY "shop_members_select_self_or_owner"
  ON public.shop_members FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_shop_owner(shop_id));

CREATE POLICY "shop_members_insert_owner"
  ON public.shop_members FOR INSERT
  TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

CREATE POLICY "shop_members_update_owner"
  ON public.shop_members FOR UPDATE
  TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

CREATE POLICY "shop_members_delete_owner"
  ON public.shop_members FOR DELETE
  TO authenticated
  USING (public.is_shop_owner(shop_id));

-- CATEGORIES: active members can SELECT; only owner can INSERT/UPDATE/DELETE
CREATE POLICY "categories_select_member"
  ON public.categories FOR SELECT
  TO authenticated
  USING (public.is_active_shop_member(shop_id));

CREATE POLICY "categories_insert_owner"
  ON public.categories FOR INSERT
  TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

CREATE POLICY "categories_update_owner"
  ON public.categories FOR UPDATE
  TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

CREATE POLICY "categories_delete_owner"
  ON public.categories FOR DELETE
  TO authenticated
  USING (public.is_shop_owner(shop_id));

-- ITEMS: active members can SELECT; only owner can INSERT/UPDATE/DELETE directly
-- Staff MUST update item quantity exclusively through the adjust_stock() RPC.
CREATE POLICY "items_select_member"
  ON public.items FOR SELECT
  TO authenticated
  USING (public.is_active_shop_member(shop_id));

CREATE POLICY "items_insert_owner"
  ON public.items FOR INSERT
  TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

CREATE POLICY "items_update_owner"
  ON public.items FOR UPDATE
  TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

CREATE POLICY "items_delete_owner"
  ON public.items FOR DELETE
  TO authenticated
  USING (public.is_shop_owner(shop_id));

-- STOCK_LOGS: active members can SELECT; only owner (or adjust_stock RPC) can write
CREATE POLICY "stock_logs_select_member"
  ON public.stock_logs FOR SELECT
  TO authenticated
  USING (public.is_active_shop_member(shop_id));

CREATE POLICY "stock_logs_insert_owner"
  ON public.stock_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

CREATE POLICY "stock_logs_update_owner"
  ON public.stock_logs FOR UPDATE
  TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

CREATE POLICY "stock_logs_delete_owner"
  ON public.stock_logs FOR DELETE
  TO authenticated
  USING (public.is_shop_owner(shop_id));

-- CUSTOMERS: strictly OWNER only (staff cannot read or write)
CREATE POLICY "customers_owner_all"
  ON public.customers FOR ALL
  TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

-- KHATA_ENTRIES: strictly OWNER only (staff cannot read or write)
CREATE POLICY "khata_entries_owner_all"
  ON public.khata_entries FOR ALL
  TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

-- ============================================================================
-- 5. SECURE RPC FUNCTIONS
-- ============================================================================

-- Adjust stock safely for both Owner and Staff, recording a stock_log atomically.
CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_item_id uuid,
  p_change numeric,
  p_reason text,
  p_note text DEFAULT NULL
)
RETURNS public.items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_item public.items;
  v_new_qty numeric;
  v_actual_change numeric;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  IF p_reason NOT IN ('sold', 'purchased', 'correction', 'wasted') THEN
    RAISE EXCEPTION 'INVALID_REASON';
  END IF;

  IF p_change IS NULL OR p_change = 0 THEN
    RAISE EXCEPTION 'INVALID_CHANGE';
  END IF;

  SELECT * INTO v_item
  FROM public.items
  WHERE id = p_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ITEM_NOT_FOUND';
  END IF;

  IF NOT public.is_active_shop_member(v_item.shop_id) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  v_new_qty := ROUND((v_item.quantity + p_change)::numeric, 3);
  IF v_new_qty < 0 THEN
    RAISE EXCEPTION 'INSUFFICIENT_STOCK';
  END IF;

  v_actual_change := ROUND((v_new_qty - v_item.quantity)::numeric, 3);

  UPDATE public.items
  SET
    quantity = v_new_qty,
    updated_at = now(),
    updated_by = v_user_id
  WHERE id = p_item_id
  RETURNING * INTO v_item;

  INSERT INTO public.stock_logs (
    shop_id,
    item_id,
    change,
    reason,
    note,
    created_by
  ) VALUES (
    v_item.shop_id,
    v_item.id,
    v_actual_change,
    p_reason,
    NULLIF(trim(COALESCE(p_note, '')), ''),
    v_user_id
  );

  RETURN v_item;
END;
$$;

-- Owner onboarding: creates a new shop, assigns owner membership, and adds starter categories.
CREATE OR REPLACE FUNCTION public.create_shop_with_owner(
  p_shop_name text,
  p_owner_name text
)
RETURNS TABLE (
  shop_id uuid,
  shop_name text,
  staff_join_code text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_shop_id uuid;
  v_code text;
  v_clean_shop text := trim(COALESCE(p_shop_name, ''));
  v_clean_owner text := trim(COALESCE(p_owner_name, ''));
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  IF char_length(v_clean_shop) = 0 OR char_length(v_clean_owner) = 0 THEN
    RAISE EXCEPTION 'INVALID_INPUT';
  END IF;

  v_code := public.generate_staff_join_code();

  INSERT INTO public.shops (name, created_by, staff_join_code)
  VALUES (v_clean_shop, v_user_id, v_code)
  RETURNING id INTO v_shop_id;

  INSERT INTO public.shop_members (shop_id, user_id, role, display_name, is_active)
  VALUES (v_shop_id, v_user_id, 'owner', v_clean_owner, true);

  -- Starter Kirana & Bakery categories
  INSERT INTO public.categories (shop_id, name_hi, name_en, sort_order) VALUES
    (v_shop_id, 'आटा, चावल और दाल', 'Atta, Rice & Dal', 1),
    (v_shop_id, 'तेल, घी और मसाले', 'Oil, Ghee & Spices', 2),
    (v_shop_id, 'चाय, चीनी और दूध', 'Tea, Sugar & Dairy', 3),
    (v_shop_id, 'बिस्कुट और नमकीन', 'Biscuits & Snacks', 4),
    (v_shop_id, 'साबुन और घरेलू सामान', 'Soap & Household', 5),
    (v_shop_id, 'ब्रेड, पाव और बन', 'Bread, Pav & Buns', 6),
    (v_shop_id, 'केक, टोस्ट और बेकरी', 'Cake, Toast & Bakery', 7);

  RETURN QUERY SELECT v_shop_id, v_clean_shop, v_code;
END;
$$;

-- Staff onboarding: joins an existing shop as 'staff' using the 6-character code.
CREATE OR REPLACE FUNCTION public.join_shop_by_code(
  p_join_code text,
  p_display_name text
)
RETURNS TABLE (
  shop_id uuid,
  shop_name text,
  role text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_clean_code text := upper(trim(COALESCE(p_join_code, '')));
  v_clean_name text := trim(COALESCE(p_display_name, ''));
  v_shop public.shops;
  v_existing public.shop_members;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  IF char_length(v_clean_code) <> 6 OR char_length(v_clean_name) = 0 THEN
    RAISE EXCEPTION 'INVALID_INPUT';
  END IF;

  SELECT * INTO v_shop
  FROM public.shops
  WHERE staff_join_code = v_clean_code;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_JOIN_CODE';
  END IF;

  SELECT * INTO v_existing
  FROM public.shop_members
  WHERE public.shop_members.shop_id = v_shop.id
    AND public.shop_members.user_id = v_user_id;

  IF FOUND THEN
    IF NOT v_existing.is_active THEN
      RAISE EXCEPTION 'MEMBER_DEACTIVATED';
    END IF;
    RETURN QUERY SELECT v_shop.id, v_shop.name, v_existing.role;
    RETURN;
  END IF;

  INSERT INTO public.shop_members (shop_id, user_id, role, display_name, is_active)
  VALUES (v_shop.id, v_user_id, 'staff', v_clean_name, true);

  RETURN QUERY SELECT v_shop.id, v_shop.name, 'staff'::text;
END;
$$;

-- Owner can regenerate the 6-character staff join code if needed.
CREATE OR REPLACE FUNCTION public.regenerate_join_code(p_shop_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_code text;
BEGIN
  IF NOT public.is_shop_owner(p_shop_id) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  v_new_code := public.generate_staff_join_code();

  UPDATE public.shops
  SET staff_join_code = v_new_code
  WHERE id = p_shop_id;

  RETURN v_new_code;
END;
$$;

-- Safe lookup of member display names (for "last updated by" & stock_logs)
CREATE OR REPLACE FUNCTION public.get_shop_member_names(p_shop_id uuid)
RETURNS TABLE (
  user_id uuid,
  display_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_active_shop_member(p_shop_id) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  RETURN QUERY
  SELECT sm.user_id, sm.display_name
  FROM public.shop_members sm
  WHERE sm.shop_id = p_shop_id;
END;
$$;

-- Grant execute permissions on RPCs to authenticated users
GRANT EXECUTE ON FUNCTION public.adjust_stock(uuid, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_shop_with_owner(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_shop_by_code(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_join_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_shop_member_names(uuid) TO authenticated;

-- ============================================================================
-- 6. REALTIME PUBLICATION
-- ============================================================================

ALTER TABLE public.items REPLICA IDENTITY FULL;
ALTER TABLE public.categories REPLICA IDENTITY FULL;
ALTER TABLE public.stock_logs REPLICA IDENTITY FULL;
ALTER TABLE public.customers REPLICA IDENTITY FULL;
ALTER TABLE public.khata_entries REPLICA IDENTITY FULL;
ALTER TABLE public.shop_members REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'items'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.items;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'categories'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.categories;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'stock_logs'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.stock_logs;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'customers'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.customers;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'khata_entries'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.khata_entries;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'shop_members'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.shop_members;
  END IF;
END $$;

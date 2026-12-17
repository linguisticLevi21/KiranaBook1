-- Khata Module: Computed Balances View, Immutable Audit Trail, and Quick Sale on Udhar RPC
-- Run this in Supabase SQL Editor after previous migrations.

-- 1. Add edit metadata to khata_entries
ALTER TABLE public.khata_entries
  ADD COLUMN IF NOT EXISTS updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2. Immutable Audit Table for Khata Entries (Owner-only SELECT; trigger writes only)
CREATE TABLE IF NOT EXISTS public.khata_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL,
  entry_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('created', 'updated', 'deleted')),
  old_type text,
  old_amount numeric(12, 2),
  old_note text,
  old_created_at timestamptz,
  new_type text,
  new_amount numeric(12, 2),
  new_note text,
  new_created_at timestamptz,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_khata_audit_logs_shop_customer
  ON public.khata_audit_logs(shop_id, customer_id, created_at DESC);

ALTER TABLE public.khata_audit_logs ENABLE ROW LEVEL SECURITY;

-- Strictly OWNER only (staff cannot read; nobody can directly tamper via API)
CREATE POLICY "khata_audit_logs_owner_select"
  ON public.khata_audit_logs FOR SELECT
  TO authenticated
  USING (public.is_shop_owner(shop_id));

-- 3. Trigger function to log every INSERT / UPDATE / DELETE on khata_entries
CREATE OR REPLACE FUNCTION public.log_khata_entry_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.khata_audit_logs (
      shop_id, customer_id, entry_id, action,
      new_type, new_amount, new_note, new_created_at,
      actor_id
    ) VALUES (
      NEW.shop_id, NEW.customer_id, NEW.id, 'created',
      NEW.type, NEW.amount, NEW.note, NEW.created_at,
      COALESCE(NEW.created_by, auth.uid())
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.khata_audit_logs (
      shop_id, customer_id, entry_id, action,
      old_type, old_amount, old_note, old_created_at,
      new_type, new_amount, new_note, new_created_at,
      actor_id
    ) VALUES (
      NEW.shop_id, NEW.customer_id, NEW.id, 'updated',
      OLD.type, OLD.amount, OLD.note, OLD.created_at,
      NEW.type, NEW.amount, NEW.note, NEW.created_at,
      COALESCE(NEW.updated_by, auth.uid())
    );
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.khata_audit_logs (
      shop_id, customer_id, entry_id, action,
      old_type, old_amount, old_note, old_created_at,
      actor_id
    ) VALUES (
      OLD.shop_id, OLD.customer_id, OLD.id, 'deleted',
      OLD.type, OLD.amount, OLD.note, OLD.created_at,
      auth.uid()
    );
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_khata_entries_audit ON public.khata_entries;
CREATE TRIGGER trg_khata_entries_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.khata_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.log_khata_entry_audit();

-- 4. Computed Customer Balances SQL View (security_invoker enforces RLS on base tables!)
CREATE OR REPLACE VIEW public.customer_balances
WITH (security_invoker = true)
AS
SELECT
  c.id AS customer_id,
  c.shop_id,
  c.name,
  c.phone,
  c.created_at,
  COALESCE(SUM(CASE WHEN e.type = 'udhar' THEN e.amount ELSE 0 END), 0)::numeric(12, 2) AS total_udhar,
  COALESCE(SUM(CASE WHEN e.type = 'jama' THEN e.amount ELSE 0 END), 0)::numeric(12, 2) AS total_jama,
  COALESCE(
    SUM(
      CASE
        WHEN e.type = 'udhar' THEN e.amount
        WHEN e.type = 'jama' THEN -e.amount
        ELSE 0
      END
    ),
    0
  )::numeric(12, 2) AS balance,
  MAX(e.created_at) AS last_entry_at
FROM public.customers c
LEFT JOIN public.khata_entries e ON e.customer_id = c.id
GROUP BY c.id, c.shop_id, c.name, c.phone, c.created_at;

GRANT SELECT ON public.customer_balances TO authenticated;

-- 5. Atomic Owner-Only RPC: Quick Sale on Udhar
-- Picks items, reduces stock, writes stock_logs, and creates one udhar khata_entry.
CREATE OR REPLACE FUNCTION public.quick_sale_on_udhar(
  p_customer_id uuid,
  p_items jsonb,
  p_note text DEFAULT NULL,
  p_entry_date timestamptz DEFAULT now()
)
RETURNS public.khata_entries
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_customer public.customers;
  v_line jsonb;
  v_item_id uuid;
  v_qty numeric;
  v_item public.items;
  v_new_qty numeric;
  v_line_total numeric;
  v_grand_total numeric := 0;
  v_parts text[] := ARRAY[]::text[];
  v_summary_note text;
  v_entry public.khata_entries;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  SELECT * INTO v_customer
  FROM public.customers
  WHERE id = p_customer_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CUSTOMER_NOT_FOUND';
  END IF;

  IF NOT public.is_shop_owner(v_customer.shop_id) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'EMPTY_ITEMS';
  END IF;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := (v_line->>'item_id')::uuid;
    v_qty := ROUND(((v_line->>'quantity')::numeric), 3);

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'INVALID_QUANTITY';
    END IF;

    SELECT * INTO v_item
    FROM public.items
    WHERE id = v_item_id
      AND shop_id = v_customer.shop_id
      AND is_active = true
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ITEM_NOT_FOUND';
    END IF;

    v_new_qty := ROUND((v_item.quantity - v_qty)::numeric, 3);
    IF v_new_qty < 0 THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK';
    END IF;

    UPDATE public.items
    SET
      quantity = v_new_qty,
      updated_at = now(),
      updated_by = v_user_id
    WHERE id = v_item.id;

    INSERT INTO public.stock_logs (
      shop_id,
      item_id,
      change,
      reason,
      note,
      created_by
    ) VALUES (
      v_customer.shop_id,
      v_item.id,
      -v_qty,
      'sold',
      'Udhar: ' || v_customer.name,
      v_user_id
    );

    v_line_total := ROUND((v_item.price * v_qty)::numeric, 2);
    v_grand_total := ROUND((v_grand_total + v_line_total)::numeric, 2);
    v_parts := array_append(v_parts, v_item.name_hi || ' x' || trim(to_char(v_qty, 'FM999999990.###')));
  END LOOP;

  IF v_grand_total <= 0 THEN
    RAISE EXCEPTION 'INVALID_TOTAL';
  END IF;

  v_summary_note := array_to_string(v_parts, ', ');
  IF NULLIF(trim(COALESCE(p_note, '')), '') IS NOT NULL THEN
    v_summary_note := v_summary_note || ' — ' || trim(p_note);
  END IF;

  INSERT INTO public.khata_entries (
    shop_id,
    customer_id,
    type,
    amount,
    note,
    created_by,
    created_at
  ) VALUES (
    v_customer.shop_id,
    v_customer.id,
    'udhar',
    v_grand_total,
    v_summary_note,
    v_user_id,
    COALESCE(p_entry_date, now())
  )
  RETURNING * INTO v_entry;

  RETURN v_entry;
END;
$$;

GRANT EXECUTE ON FUNCTION public.quick_sale_on_udhar(uuid, jsonb, text, timestamptz) TO authenticated;

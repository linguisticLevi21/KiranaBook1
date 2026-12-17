-- Offline Idempotency Keys, Quantity Bounds, and App Error Logging Table

-- 1. Idempotency keys for offline sync queue deduplication
ALTER TABLE public.stock_logs
  ADD COLUMN IF NOT EXISTS idempotency_key uuid;

CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_logs_idempotency_key
  ON public.stock_logs(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.khata_entries
  ADD COLUMN IF NOT EXISTS idempotency_key uuid;

CREATE UNIQUE INDEX IF NOT EXISTS idx_khata_entries_idempotency_key
  ON public.khata_entries(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 2. Upgrade adjust_stock with optional idempotency key and safe upper bounds
CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_item_id uuid,
  p_change numeric,
  p_reason text,
  p_note text DEFAULT NULL,
  p_idempotency_key uuid DEFAULT NULL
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

  IF p_change IS NULL OR p_change = 0 OR abs(p_change) > 10000 THEN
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

  -- Idempotency check: if offline-queued mutation was already applied, return current item safely
  IF p_idempotency_key IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.stock_logs WHERE idempotency_key = p_idempotency_key
  ) THEN
    RETURN v_item;
  END IF;

  v_new_qty := ROUND((v_item.quantity + p_change)::numeric, 3);
  IF v_new_qty < 0 THEN
    RAISE EXCEPTION 'INSUFFICIENT_STOCK';
  END IF;

  IF v_new_qty > 100000 THEN
    RAISE EXCEPTION 'QUANTITY_TOO_LARGE';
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
    created_by,
    idempotency_key
  ) VALUES (
    v_item.shop_id,
    v_item.id,
    v_actual_change,
    p_reason,
    NULLIF(trim(COALESCE(p_note, '')), ''),
    v_user_id,
    p_idempotency_key
  );

  RETURN v_item;
END;
$$;

GRANT EXECUTE ON FUNCTION public.adjust_stock(uuid, numeric, text, text, uuid) TO authenticated;

-- 3. Basic App Error Logging Table
CREATE TABLE IF NOT EXISTS public.app_error_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  source text NOT NULL,
  message text NOT NULL,
  stack text,
  context jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_error_logs_created_at
  ON public.app_error_logs(created_at DESC);

ALTER TABLE public.app_error_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "app_error_logs_insert_self"
  ON public.app_error_logs FOR INSERT
  TO authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

CREATE POLICY "app_error_logs_select_owner"
  ON public.app_error_logs FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (shop_id IS NOT NULL AND public.is_shop_owner(shop_id))
  );

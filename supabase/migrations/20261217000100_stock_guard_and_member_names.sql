-- Incremental migration:
-- 1. Enforce strict >= 0 stock check in adjust_stock (never allow going below 0)
-- 2. Add get_shop_member_names() RPC so staff and owner can both see who updated an item or stock_log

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

GRANT EXECUTE ON FUNCTION public.adjust_stock(uuid, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_shop_member_names(uuid) TO authenticated;

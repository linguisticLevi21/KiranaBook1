-- ============================================================================
-- Dukan Saathi: Comprehensive RLS & Khata Verification SQL Tests
-- Runs inside a transaction and rolls back cleanly (leaves zero test data).
-- Execute in Supabase SQL Editor or `psql` to verify all RLS guarantees.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_owner_a uuid := '11111111-1111-1111-1111-111111111111';
  v_staff_a uuid := '22222222-2222-2222-2222-222222222222';
  v_owner_b uuid := '33333333-3333-3333-3333-333333333333';

  v_shop_a uuid;
  v_shop_b uuid;
  v_code_a text;
  v_cust_id uuid;
  v_item_id uuid;
  v_entry_id uuid;
  v_count integer;
  v_balance numeric;
  v_blocked boolean;
BEGIN
  -- Seed minimal auth.users rows for foreign key integrity inside this test txn
  INSERT INTO auth.users (id, email)
  VALUES
    (v_owner_a, 'test-owner-a@dukan.local'),
    (v_staff_a, 'test-staff-a@dukan.local'),
    (v_owner_b, 'test-owner-b@dukan.local')
  ON CONFLICT (id) DO NOTHING;

  -- --------------------------------------------------------------------------
  -- 1. OWNER A creates Shop A, an item, a customer, and khata entries
  -- --------------------------------------------------------------------------
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_a::text, 'role', 'authenticated')::text, true);

  SELECT shop_id, staff_join_code INTO v_shop_a, v_code_a
  FROM public.create_shop_with_owner('Test Shop A', 'Chachu A');

  INSERT INTO public.items (shop_id, name_hi, name_en, unit, price, quantity, low_stock_threshold, updated_by)
  VALUES (v_shop_a, 'आटा टेस्ट', 'Test Atta', 'kg', 40, 10, 2, v_owner_a)
  RETURNING id INTO v_item_id;

  INSERT INTO public.customers (shop_id, name, phone)
  VALUES (v_shop_a, 'Suresh Ji', '9876543210')
  RETURNING id INTO v_cust_id;

  INSERT INTO public.khata_entries (shop_id, customer_id, type, amount, note, created_by)
  VALUES (v_shop_a, v_cust_id, 'udhar', 500, 'Atta & Oil', v_owner_a)
  RETURNING id INTO v_entry_id;

  INSERT INTO public.khata_entries (shop_id, customer_id, type, amount, note, created_by)
  VALUES (v_shop_a, v_cust_id, 'jama', 150, 'Cash', v_owner_a);

  -- Verify computed SQL view balance = 500 - 150 = 350
  SELECT balance INTO v_balance
  FROM public.customer_balances
  WHERE customer_id = v_cust_id;

  IF v_balance <> 350 THEN
    RAISE EXCEPTION 'TEST_FAIL: Expected customer_balances=350, got %', v_balance;
  END IF;

  -- Verify audit log captured inserts
  SELECT count(*) INTO v_count
  FROM public.khata_audit_logs
  WHERE customer_id = v_cust_id AND action = 'created';

  IF v_count <> 2 THEN
    RAISE EXCEPTION 'TEST_FAIL: Expected 2 created audit logs, got %', v_count;
  END IF;

  -- Test quick_sale_on_udhar RPC as Owner A (2 kg * 40 = ₹80, stock becomes 8)
  PERFORM public.quick_sale_on_udhar(
    v_cust_id,
    jsonb_build_array(jsonb_build_object('item_id', v_item_id, 'quantity', 2)),
    'Quick test'
  );

  SELECT balance INTO v_balance FROM public.customer_balances WHERE customer_id = v_cust_id;
  IF v_balance <> 430 THEN
    RAISE EXCEPTION 'TEST_FAIL: Expected customer_balances=430 after quick sale, got %', v_balance;
  END IF;

  -- --------------------------------------------------------------------------
  -- 2. STAFF A joins Shop A and tries forbidden Khata & Price operations
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_staff_a::text, 'role', 'authenticated')::text, true);

  PERFORM public.join_shop_by_code(v_code_a, 'Raju Staff');

  -- Staff CAN read items
  SELECT count(*) INTO v_count FROM public.items WHERE shop_id = v_shop_a;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'TEST_FAIL: Staff should be able to read shop items';
  END IF;

  -- Staff CANNOT read customers
  SELECT count(*) INTO v_count FROM public.customers WHERE shop_id = v_shop_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST_FAIL: Staff read % rows from customers (expected 0)', v_count;
  END IF;

  -- Staff CANNOT read khata_entries
  SELECT count(*) INTO v_count FROM public.khata_entries WHERE shop_id = v_shop_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST_FAIL: Staff read % rows from khata_entries (expected 0)', v_count;
  END IF;

  -- Staff CANNOT read customer_balances view
  SELECT count(*) INTO v_count FROM public.customer_balances WHERE shop_id = v_shop_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST_FAIL: Staff read % rows from customer_balances (expected 0)', v_count;
  END IF;

  -- Staff CANNOT read khata_audit_logs
  SELECT count(*) INTO v_count FROM public.khata_audit_logs WHERE shop_id = v_shop_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST_FAIL: Staff read % rows from khata_audit_logs (expected 0)', v_count;
  END IF;

  -- Staff CANNOT INSERT into customers
  v_blocked := false;
  BEGIN
    INSERT INTO public.customers (shop_id, name) VALUES (v_shop_a, 'Hack Customer');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST_FAIL: Staff was able to INSERT into customers';
  END IF;

  -- Staff CANNOT INSERT into khata_entries
  v_blocked := false;
  BEGIN
    INSERT INTO public.khata_entries (shop_id, customer_id, type, amount)
    VALUES (v_shop_a, v_cust_id, 'jama', 999);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST_FAIL: Staff was able to INSERT into khata_entries';
  END IF;

  -- Staff CANNOT call quick_sale_on_udhar
  v_blocked := false;
  BEGIN
    PERFORM public.quick_sale_on_udhar(
      v_cust_id,
      jsonb_build_array(jsonb_build_object('item_id', v_item_id, 'quantity', 1))
    );
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%UNAUTHORIZED%' THEN
      v_blocked := true;
    END IF;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST_FAIL: Staff was able to call quick_sale_on_udhar';
  END IF;

  -- Staff CANNOT directly change item price (RLS blocks UPDATE -> 0 rows updated)
  UPDATE public.items SET price = 1 WHERE id = v_item_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST_FAIL: Staff was able to update item price directly';
  END IF;

  -- Staff CAN adjust stock via adjust_stock RPC, and CANNOT go below 0
  PERFORM public.adjust_stock(v_item_id, -1, 'sold', 'Staff sale');

  v_blocked := false;
  BEGIN
    PERFORM public.adjust_stock(v_item_id, -100, 'sold', 'Too much');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%INSUFFICIENT_STOCK%' THEN
      v_blocked := true;
    END IF;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST_FAIL: adjust_stock allowed going below 0';
  END IF;

  -- --------------------------------------------------------------------------
  -- 3. OWNER B (another shop) CANNOT see any data from Shop A
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_b::text, 'role', 'authenticated')::text, true);

  SELECT shop_id INTO v_shop_b FROM public.create_shop_with_owner('Test Shop B', 'Owner B');

  SELECT count(*) INTO v_count FROM public.customers WHERE shop_id = v_shop_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST_FAIL: Owner B read Shop A customers';
  END IF;

  SELECT count(*) INTO v_count FROM public.khata_entries WHERE shop_id = v_shop_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST_FAIL: Owner B read Shop A khata_entries';
  END IF;

  SELECT count(*) INTO v_count FROM public.items WHERE shop_id = v_shop_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST_FAIL: Owner B read Shop A items';
  END IF;

  RAISE NOTICE 'ALL_RLS_AND_KHATA_TESTS_PASSED';
END $$;

ROLLBACK;

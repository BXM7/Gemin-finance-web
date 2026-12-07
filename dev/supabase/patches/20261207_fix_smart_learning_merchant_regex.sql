-- GEMIN FINANCE DEV PATCH
-- Fix Merchant / Merchant reference extraction in Smart Learning.
-- Apply ONLY to a disposable DEV database after reviewing this function.
-- Do NOT run against Production as part of this development patch.

CREATE OR REPLACE FUNCTION public.gemin_learn_merchant_category(
  p_owner_id uuid,
  p_raw_notification text,
  p_category_id text,
  p_direction text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_match text[];
  v_merchant text;
  v_key text;
  v_flow text;
  v_category public.categories%rowtype;
BEGIN
  IF p_owner_id IS NULL OR p_category_id IS NULL THEN
    RETURN jsonb_build_object('learned', false, 'reason', 'missing_owner_or_category');
  END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() <> p_owner_id THEN
    RAISE EXCEPTION 'Not authorized to learn for another owner';
  END IF;

  v_flow := CASE
    WHEN upper(coalesce(p_direction, '')) IN ('IN', 'INCOME') THEN 'INCOME'
    WHEN upper(coalesce(p_direction, '')) IN ('OUT', 'EXPENSE') THEN 'EXPENSE'
    ELSE NULL
  END;

  IF v_flow IS NULL THEN
    RETURN jsonb_build_object('learned', false, 'reason', 'invalid_direction');
  END IF;

  SELECT *
  INTO v_category
  FROM public.categories
  WHERE owner_id = p_owner_id
    AND category_id = p_category_id
    AND status = 'ACTIVE'
    AND coalesce(is_active, 1) = 1
    AND flow_type = v_flow;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('learned', false, 'reason', 'category_not_active_or_flow_mismatch');
  END IF;

  -- Build the negated character class with actual newline characters.
  -- This avoids SQL-string escaping turning \n / \r into literal letters.
  v_match := regexp_match(
    coalesce(p_raw_notification, ''),
    'Merchant( reference)?[[:space:]]*:[[:space:]]*([^' || chr(10) || chr(13) || ']+)',
    'i'
  );

  v_merchant := nullif(btrim(v_match[2]), '');
  IF v_merchant IS NULL THEN
    RETURN jsonb_build_object('learned', false, 'reason', 'merchant_not_found');
  END IF;

  v_merchant := left(regexp_replace(v_merchant, '[[:space:]]+', ' ', 'g'), 120);
  v_key := lower(regexp_replace(v_merchant, '[^[:alnum:]]+', '', 'g'));

  IF length(v_key) < 2 THEN
    RETURN jsonb_build_object('learned', false, 'reason', 'merchant_key_too_short');
  END IF;

  INSERT INTO public.gemin_merchant_memory (
    owner_id,
    merchant_key,
    merchant_name,
    flow_type,
    category_id,
    confirmation_count,
    first_confirmed_at,
    last_confirmed_at,
    updated_at
  )
  VALUES (
    p_owner_id,
    v_key,
    v_merchant,
    v_flow,
    p_category_id,
    1,
    now(),
    now(),
    now()
  )
  ON CONFLICT (owner_id, merchant_key, flow_type, category_id)
  DO UPDATE SET
    merchant_name = excluded.merchant_name,
    confirmation_count = public.gemin_merchant_memory.confirmation_count + 1,
    last_confirmed_at = now(),
    updated_at = now();

  RETURN jsonb_build_object(
    'learned', true,
    'merchant', v_merchant,
    'merchant_key', v_key,
    'flow_type', v_flow,
    'category_id', p_category_id
  );
END;
$function$;

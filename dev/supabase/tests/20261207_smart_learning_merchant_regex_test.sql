-- Read-only regression test for the Smart Learning merchant extractor.
-- Run against DEV only. This script does not insert or update any data.

DO $test$
DECLARE
  v_raw text;
  v_match text[];
BEGIN
  v_raw := 'Title: Bank alert' || chr(10) ||
           'Body: Payment made' || chr(10) ||
           'Merchant: Coffee House' || chr(10) ||
           'Amount: 10 LAK';
  v_match := regexp_match(
    v_raw,
    'Merchant( reference)?[[:space:]]*:[[:space:]]*([^' || chr(10) || chr(13) || ']+)',
    'i'
  );
  IF v_match[2] IS DISTINCT FROM 'Coffee House' THEN
    RAISE EXCEPTION 'Merchant: extraction failed; got %', v_match[2];
  END IF;

  v_raw := 'Title: Bank alert' || chr(10) ||
           'Body: Payment made' || chr(10) ||
           'Merchant reference: Mini Mart' || chr(10) ||
           'Amount: 10 LAK';
  v_match := regexp_match(
    v_raw,
    'Merchant( reference)?[[:space:]]*:[[:space:]]*([^' || chr(10) || chr(13) || ']+)',
    'i'
  );
  IF v_match[2] IS DISTINCT FROM 'Mini Mart' THEN
    RAISE EXCEPTION 'Merchant reference: extraction failed; got %', v_match[2];
  END IF;
END;
$test$;

SELECT 'Smart Learning merchant regex tests passed' AS result;

-- Make customer delivery creation safe to retry after a lost network response.
-- A quote is the one-time idempotency key for a delivery request.
ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS source_quote_id uuid
  REFERENCES public.delivery_quotes(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS deliveries_source_quote_id_uidx
  ON public.deliveries(source_quote_id)
  WHERE source_quote_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_delivery_from_quote(
  p_quote_id uuid,
  p_pickup_label text,
  p_dropoff_label text,
  p_parcel_category text,
  p_recipient_name text DEFAULT NULL,
  p_recipient_phone text DEFAULT NULL,
  p_customer_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_quote public.delivery_quotes;
  v_delivery public.deliveries;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_pickup_label IS NULL OR length(btrim(p_pickup_label)) NOT BETWEEN 1 AND 160
     OR p_dropoff_label IS NULL OR length(btrim(p_dropoff_label)) NOT BETWEEN 1 AND 160 THEN
    RAISE EXCEPTION 'Pickup and dropoff labels must contain 1 to 160 characters';
  END IF;
  IF p_parcel_category IS NULL OR p_parcel_category NOT IN ('small_parcel','document','medium_parcel') THEN
    RAISE EXCEPTION 'Unsupported parcel category';
  END IF;
  IF p_recipient_name IS NOT NULL AND length(btrim(p_recipient_name)) > 100 THEN
    RAISE EXCEPTION 'Recipient name is too long';
  END IF;
  IF p_recipient_phone IS NOT NULL AND p_recipient_phone !~ '^[+][1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'Recipient phone must be a valid international number';
  END IF;
  IF p_customer_note IS NOT NULL AND length(btrim(p_customer_note)) > 500 THEN
    RAISE EXCEPTION 'Delivery instructions are too long';
  END IF;

  SELECT * INTO v_quote
    FROM public.delivery_quotes
   WHERE id = p_quote_id AND customer_id = v_uid
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quote is invalid or unavailable';
  END IF;

  -- A retry with the same quote returns the original order, never a second order.
  IF v_quote.used_at IS NOT NULL THEN
    SELECT * INTO v_delivery
      FROM public.deliveries
     WHERE source_quote_id = p_quote_id AND customer_id = v_uid;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'delivery_id', v_delivery.id,
        'reference', v_delivery.public_reference,
        'status', v_delivery.status,
        'fare_xof', v_delivery.quoted_fare_xof,
        'currency', 'XOF',
        'reused', true
      );
    END IF;
    RAISE EXCEPTION 'Quote is invalid, expired or already used';
  END IF;

  IF v_quote.expires_at <= now() THEN
    RAISE EXCEPTION 'Quote is invalid, expired or already used';
  END IF;

  INSERT INTO public.deliveries(
    public_reference, customer_id, source_quote_id,
    pickup_label, pickup_location, dropoff_label, dropoff_location,
    recipient_name, recipient_phone, customer_note, parcel_category,
    quoted_fare_xof, commission_percent, status
  ) VALUES (
    NULL, v_uid, v_quote.id,
    btrim(p_pickup_label), v_quote.pickup_location,
    btrim(p_dropoff_label), v_quote.dropoff_location,
    nullif(btrim(coalesce(p_recipient_name,'')), ''),
    nullif(btrim(coalesce(p_recipient_phone,'')), ''),
    nullif(btrim(coalesce(p_customer_note,'')), ''),
    p_parcel_category, v_quote.fare_xof, v_quote.commission_percent, 'pending'
  ) RETURNING * INTO v_delivery;

  UPDATE public.delivery_quotes SET used_at = now() WHERE id = v_quote.id;

  RETURN jsonb_build_object(
    'delivery_id', v_delivery.id,
    'reference', v_delivery.public_reference,
    'status', v_delivery.status,
    'fare_xof', v_delivery.quoted_fare_xof,
    'currency', 'XOF',
    'reused', false
  );
END;
$function$;

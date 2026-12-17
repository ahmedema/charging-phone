-- دالة آمنة لقراءة فاتورة زبون واحد فقط عبر رابط الفاتورة العام (بدون كشف بيانات باقي الزبائن)
-- يمكنك تشغيل هذا السكريبت مرة واحدة في Supabase SQL Editor لتفعيل التحديث الحي التلقائي في رابط الفاتورة

CREATE OR REPLACE FUNCTION public.get_customer_invoice(p_customer_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer JSONB;
  v_orders JSONB;
  v_items JSONB;
  v_payments JSONB;
BEGIN
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'phone', c.phone,
    'total_debt', c.total_debt,
    'created_at', c.created_at
  )
  INTO v_customer
  FROM public.laundry_customers c
  WHERE c.id = p_customer_id
  LIMIT 1;

  IF v_customer IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(o) ORDER BY o.created_at DESC), '[]'::jsonb)
  INTO v_orders
  FROM (
    SELECT id, customer_id, customer_name, order_date, total_amount, paid_amount, remaining_debt, payment_status, order_status, notes, created_at
    FROM public.laundry_orders
    WHERE customer_id = p_customer_id
    ORDER BY created_at DESC
    LIMIT 100
  ) o;

  SELECT COALESCE(jsonb_agg(to_jsonb(i) ORDER BY i.created_at ASC), '[]'::jsonb)
  INTO v_items
  FROM public.laundry_order_items i
  WHERE i.order_id IN (
    SELECT id FROM public.laundry_orders WHERE customer_id = p_customer_id
  );

  SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.payment_date DESC), '[]'::jsonb)
  INTO v_payments
  FROM (
    SELECT id, customer_id, customer_name, amount, notes, payment_date, created_at
    FROM public.laundry_payments
    WHERE customer_id = p_customer_id
    ORDER BY payment_date DESC
    LIMIT 100
  ) p;

  RETURN jsonb_build_object(
    'customer', v_customer,
    'orders', v_orders,
    'order_items', v_items,
    'payments', v_payments
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_customer_invoice(TEXT) TO anon, authenticated;

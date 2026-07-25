-- هذا السكريبت يقوم بإضافة عمود user_id لكل الجداول (للمغسلة ومحطة الشحن)
-- ثم يقوم بربط جميع البيانات الحالية بالمستخدم tamer@charg.com
-- وأخيراً يقوم بتفعيل سياسات الحماية RLS لضمان عدم تداخل البيانات

DO $$
DECLARE
    target_user_id uuid;
BEGIN
    -- جلب الـ ID الخاص بحسابك الحالي
    SELECT id INTO target_user_id FROM auth.users WHERE email = 'tamer@charg.com';

    -- 1. إضافة عمود user_id لجداول محطة الشحن
    ALTER TABLE IF EXISTS public.customers ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid();
    ALTER TABLE IF EXISTS public.operations ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid();
    ALTER TABLE IF EXISTS public.prices ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid();
    
    -- 1. إضافة عمود user_id لجداول المغسلة
    ALTER TABLE IF EXISTS public.laundry_customers ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid();
    ALTER TABLE IF EXISTS public.laundry_orders ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid();
    ALTER TABLE IF EXISTS public.laundry_order_items ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid();
    ALTER TABLE IF EXISTS public.laundry_payments ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid();
    ALTER TABLE IF EXISTS public.laundry_prices ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid();

    -- 2. تحديث البيانات السابقة لربطها بحسابك (بحيث لا تضيع عليك)
    IF target_user_id IS NOT NULL THEN
        -- محطة الشحن
        UPDATE public.customers SET user_id = target_user_id WHERE user_id IS NULL;
        UPDATE public.operations SET user_id = target_user_id WHERE user_id IS NULL;
        UPDATE public.prices SET user_id = target_user_id WHERE user_id IS NULL;
        
        -- المغسلة
        UPDATE public.laundry_customers SET user_id = target_user_id WHERE user_id IS NULL;
        UPDATE public.laundry_orders SET user_id = target_user_id WHERE user_id IS NULL;
        UPDATE public.laundry_order_items SET user_id = target_user_id WHERE user_id IS NULL;
        UPDATE public.laundry_payments SET user_id = target_user_id WHERE user_id IS NULL;
        UPDATE public.laundry_prices SET user_id = target_user_id WHERE user_id IS NULL;
    END IF;
END $$;

-- 3. تفعيل الحماية (Row Level Security) وتحديث الصلاحيات

-- حذف الصلاحيات القديمة المفتوحة للجميع
DROP POLICY IF EXISTS "Allow all access to customers" ON public.customers;
DROP POLICY IF EXISTS "Allow all access to operations" ON public.operations;
DROP POLICY IF EXISTS "Allow all access to prices" ON public.prices;

DROP POLICY IF EXISTS "Allow all access to laundry_customers" ON public.laundry_customers;
DROP POLICY IF EXISTS "Allow all access to laundry_orders" ON public.laundry_orders;
DROP POLICY IF EXISTS "Allow all access to laundry_order_items" ON public.laundry_order_items;
DROP POLICY IF EXISTS "Allow all access to laundry_payments" ON public.laundry_payments;
DROP POLICY IF EXISTS "Allow all access to laundry_prices" ON public.laundry_prices;

-- إنشاء صلاحيات جديدة بحيث لا يرى المستخدم إلا بياناته فقط (لكل من المشروعين)
CREATE POLICY "user_isolated_customers" ON public.customers FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "user_isolated_operations" ON public.operations FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "user_isolated_prices" ON public.prices FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "user_isolated_laundry_customers" ON public.laundry_customers FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "user_isolated_laundry_orders" ON public.laundry_orders FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "user_isolated_laundry_order_items" ON public.laundry_order_items FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "user_isolated_laundry_payments" ON public.laundry_payments FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "user_isolated_laundry_prices" ON public.laundry_prices FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

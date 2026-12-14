-- ============================================================================
-- النور لحسابات الضرائب — تهيئة قاعدة بيانات Supabase
-- انسخ هذا الكود بالكامل والصقه في SQL Editor داخل لوحة تحكم Supabase ثم اضغط Run
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.alnour_kv (
  key_name TEXT PRIMARY KEY,
  data_json JSONB NOT NULL,
  revision BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- دالة وتريجر لزيادة رقم المراجعة تلقائياً عند كل تحديث (للمزامنة بين الأجهزة)
CREATE OR REPLACE FUNCTION public.alnour_kv_bump_revision()
RETURNS TRIGGER AS $$
BEGIN
  NEW.revision := COALESCE(OLD.revision, 0) + 1;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_alnour_kv_bump ON public.alnour_kv;
CREATE TRIGGER trg_alnour_kv_bump
BEFORE UPDATE ON public.alnour_kv
FOR EACH ROW EXECUTE FUNCTION public.alnour_kv_bump_revision();

-- تفعيل الأمان RLS والسماح بالوصول عبر مفتاح المشروع (anon / authenticated)
ALTER TABLE public.alnour_kv ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "alnour_kv_access_policy" ON public.alnour_kv;
CREATE POLICY "alnour_kv_access_policy"
ON public.alnour_kv
FOR ALL
TO anon, authenticated
USING (
  key_name IN (
    'app_companies',
    'app_clients',
    'app_invoices',
    'app_payments',
    'app_expenses',
    'app_settings',
    'app_users',
    'app_audit_logs'
  )
)
WITH CHECK (
  key_name IN (
    'app_companies',
    'app_clients',
    'app_invoices',
    'app_payments',
    'app_expenses',
    'app_settings',
    'app_users',
    'app_audit_logs'
  )
);


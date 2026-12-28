-- Defense in depth for the BlogPilot server-side database roles.
-- No privileges are granted to Supabase anon/authenticated roles.
-- The application uses its own signed session cookies; these database roles
-- are trusted server-only credentials and are never shipped to browser code.

DO $$
DECLARE
  app_table record;
BEGIN
  FOR app_table IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
    ORDER BY tablename
  LOOP
    EXECUTE format(
      'ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',
      app_table.tablename
    );

    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I',
      'blogpilot_runtime_full_access',
      app_table.tablename
    );

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO %I, %I, %I, %I, %I, %I USING (true) WITH CHECK (true)',
      'blogpilot_runtime_full_access',
      app_table.tablename,
      'blogpilot_netlify_runtime',
      'blogpilot_rt_5ee2dd988a56',
      'blogpilot_rt_61eff7c3c6ae',
      'blogpilot_rt_954732fab89b',
      'blogpilot_rt_dc9764ac2f33',
      'blogpilot_rt_fa679de10bf5'
    );
  END LOOP;
END $$;

-- Migration metadata is only used by the privileged migration runner.
-- Keep RLS enabled without adding any runtime or public policy.
ALTER TABLE public."_prisma_migrations" ENABLE ROW LEVEL SECURITY;

-- The original canonical Netlify runtime role was created before the newer
-- AI provider/spend/rate-limit tables. Restore least-privilege CRUD on only
-- these four application tables; the hashed runtime roles already have it.
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public."AiProviderCall",
             public."AiRateLimitBucket",
             public."AiSpendBudget",
             public."AiSpendReservation"
  TO "blogpilot_netlify_runtime";

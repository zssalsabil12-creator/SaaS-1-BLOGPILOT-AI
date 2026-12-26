-- Harden public Supabase API roles and explicitly authorize the trusted
-- server-side roles used by the Netlify article-generation worker.
-- Idempotent because the same change was hot-applied to production during
-- launch remediation before this Prisma migration was committed.

REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON ALL TABLES IN SCHEMA public
  FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES
  FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."AiGenerationJob"
  TO "blogpilot_netlify_runtime",
     "blogpilot_rt_5ee2dd988a56",
     "blogpilot_rt_61eff7c3c6ae",
     "blogpilot_rt_954732fab89b",
     "blogpilot_rt_dc9764ac2f33",
     "blogpilot_rt_fa679de10bf5";

DROP POLICY IF EXISTS "blogpilot_runtime_full_access"
  ON public."AiGenerationJob";

CREATE POLICY "blogpilot_runtime_full_access"
  ON public."AiGenerationJob"
  FOR ALL
  TO "blogpilot_netlify_runtime",
     "blogpilot_rt_5ee2dd988a56",
     "blogpilot_rt_61eff7c3c6ae",
     "blogpilot_rt_954732fab89b",
     "blogpilot_rt_dc9764ac2f33",
     "blogpilot_rt_fa679de10bf5"
  USING (true)
  WITH CHECK (true);

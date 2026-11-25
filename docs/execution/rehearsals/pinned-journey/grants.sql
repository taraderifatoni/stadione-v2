GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated, anon;
GRANT SELECT ON ALL TABLES IN SCHEMA auth TO authenticated, anon;

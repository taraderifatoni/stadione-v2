pkill -f "next dev" ; sleep 1
cd /home/claude/stadione-v2
(RAJAONGKIR_API_KEY=testkey RAJAONGKIR_BASE_URL=http://localhost:54399/api/v1 NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=$(node -e "console.log(require('/tmp/e2e/keys.js').anon)") SUPABASE_SERVICE_ROLE_KEY=$(node -e "console.log(require('/tmp/e2e/keys.js').service)") MERCH_ADMIN_EMAILS=admin@t.test npx next dev -p 3055 > /tmp/next.log 2>&1 &)
sleep 6

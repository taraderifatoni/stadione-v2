pkill -f "/tmp/pgrst/postgrest" ; sleep 1
bash /tmp/e2e/db.sh
psql -h /tmp -p 5544 -U pgt -q e2e -f /tmp/e2e/seed.sql
cd /tmp/e2e && (/tmp/pgrst/postgrest pgrst.conf > pgrst.log 2>&1 &) ; sleep 2

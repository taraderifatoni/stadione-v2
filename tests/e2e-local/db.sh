cd /home/claude/stadione-v2
S="psql -h /tmp -p 5544 -U pgt -q"
$S postgres -c "drop database if exists e2e" -c "create database e2e" 2>&1 | grep -v NOTICE
P="$S e2e -v ON_ERROR_STOP=1"
$P -f /tmp/base.sql
for f in 20261220000001_merch_orders 20261220000002_merch_quotes 20261220000003_merch_platform 20261225000001_merch_art_designs 20261225000002_merch_order_waitlist 20261225000011_partner_payout_accounts 20261226000010_merch_multi_partner 20261226000011_merch_chat 20261226000012_merch_mediation 20261226000013_merch_price_rules 20261229000001_merch_ship_estimate; do $P -f supabase/migrations/$f.sql 2>&1 | grep -v NOTICE; done

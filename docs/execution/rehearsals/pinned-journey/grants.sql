-- Explicit least-privilege public-schema reads only. NO auth-table read for public roles.
GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
GRANT SELECT ON public.venues, public.venue_roles, public.courts, public.court_slots,
  public.pricing_rules, public.shifts, public.bookings, public.pos_transactions,
  public.invoices, public.payment_records, public.payment_intents,
  public.juara_clubs, public.juara_club_members, public.juara_playbooks,
  public.juara_squad_slots, public.juara_players, public.juara_contracts_vault,
  public.juara_projections, public.juara_audit_logs TO authenticated, anon;
-- M-14 makes juara_* SELECT-only in PostgREST; writes go through authorized SECURITY DEFINER RPCs.
-- No broad UPDATE grant is appropriate; tenant write control is proven via juara_can_edit RPC.
REVOKE UPDATE ON public.juara_clubs FROM authenticated, anon;
-- auth.users is intentionally NOT granted to anon/authenticated; login goes through Auth only.

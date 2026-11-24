-- Owned STATE FIXTURES for lost-final-response and offline settled replay.
-- These represent a finalized attempt whose HTTP response was never seen by the cashier;
-- they are NOT proof that the provider issued a response.
BEGIN;
INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('ffffffff-0000-0000-0000-000000000011','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',44000,'cash','refunded','refunded','{}'),
       ('ffffffff-0000-0000-0000-000000000012','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',33000,'doku','refunded','refunded','{"refund_id":"RF-LOST"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.doku_refund_attempts(idempotency_key,pos_transaction_id,status,provider_refund_id,requested_by_user_id,original_invoice,provider_result)
VALUES ('REFUND-ffffffff-0000-0000-0000-000000000011','ffffffff-0000-0000-0000-000000000011','settled',NULL,'63f97f86-5e15-4ed4-baf2-3719fd5ce322',NULL,'{"status":"SUCCESS","reason":"state fixture"}'),
       ('REFUND-ffffffff-0000-0000-0000-000000000012','ffffffff-0000-0000-0000-000000000012','settled','RF-LOST','63f97f86-5e15-4ed4-baf2-3719fd5ce322','INV-REFUND-LOST-RESPONSE','{"status":"SUCCESS","refund_id":"RF-LOST","reason":"state fixture"}')
ON CONFLICT (idempotency_key) DO NOTHING;
INSERT INTO public.refunds(id,pos_transaction_id,requested_by,reason,amount,status,resolved_at)
VALUES (gen_random_uuid(),'ffffffff-0000-0000-0000-000000000011','63f97f86-5e15-4ed4-baf2-3719fd5ce322','state fixture',44000,'approved',now()),
       (gen_random_uuid(),'ffffffff-0000-0000-0000-000000000012','63f97f86-5e15-4ed4-baf2-3719fd5ce322','state fixture',33000,'approved',now())
ON CONFLICT DO NOTHING;
COMMIT;

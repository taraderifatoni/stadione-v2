-- Persistent, owned QA refund fixtures (no production IDs, no live provider).
INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('ffffffff-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',150000,'doku','completed','settled','{"orig":"qa-refund-valid"}'),
       ('ffffffff-0000-0000-0000-000000000004','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',99000,'doku','completed','settled','{"orig":"qa-refund-ineligible"}'),
       ('ffffffff-0000-0000-0000-000000000005','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',88000,'doku','completed','settled','{"orig":"qa-refund-lookup"}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.payment_records(id,user_id,venue_id,reference_type,reference_id,amount,status,doku_invoice_id)
VALUES ('ffffffff-0000-0000-0000-000000000101','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',150000,'paid','INV-REFUND-RT'),
       ('ffffffff-0000-0000-0000-000000000103','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',99000,'pending','INV-REFUND-INELIGIBLE'),
       ('ffffffff-0000-0000-0000-000000000104','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',88000,'paid','INV-REFUND-LOOKUP')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('ffffffff-0000-0000-0000-000000000201','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000001','INV-REFUND-RT',150000),
       ('ffffffff-0000-0000-0000-000000000204','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000004','INV-REFUND-INELIGIBLE',99000),
       ('ffffffff-0000-0000-0000-000000000205','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000005','INV-REFUND-LOOKUP',88000)
ON CONFLICT (id) DO NOTHING;

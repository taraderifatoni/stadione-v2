INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('ffffffff-0000-0000-0000-000000000010','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',33000,'doku','completed','settled','{}') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.payment_records(id,user_id,venue_id,reference_type,reference_id,amount,status,doku_invoice_id)
VALUES ('ffffffff-0000-0000-0000-000000000109','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',33000,'paid','INV-REFUND-CONFLICT') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('ffffffff-0000-0000-0000-000000000210','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000010','INV-REFUND-CONFLICT',33000) ON CONFLICT (id) DO NOTHING;

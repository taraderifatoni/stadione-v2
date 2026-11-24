INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('ffffffff-0000-0000-0000-000000000006','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',77000,'doku','completed','settled','{}'),
       ('ffffffff-0000-0000-0000-000000000007','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',66000,'doku','completed','settled','{}'),
       ('ffffffff-0000-0000-0000-000000000008','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',55000,'doku','completed','settled','{}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.payment_records(id,user_id,venue_id,reference_type,reference_id,amount,status,doku_invoice_id)
VALUES ('ffffffff-0000-0000-0000-000000000105','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',77000,'paid','INV-REFUND-RT-6'),
       ('ffffffff-0000-0000-0000-000000000106','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',66000,'paid','INV-REFUND-RT-7'),
       ('ffffffff-0000-0000-0000-000000000107','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',55000,'paid','INV-REFUND-RT-8')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('ffffffff-0000-0000-0000-000000000206','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000006','INV-REFUND-RT-6',77000),
       ('ffffffff-0000-0000-0000-000000000207','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000007','INV-REFUND-RT-7',66000),
       ('ffffffff-0000-0000-0000-000000000208','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000008','INV-REFUND-RT-8',55000)
ON CONFLICT (id) DO NOTHING;

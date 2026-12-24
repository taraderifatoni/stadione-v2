\set ON_ERROR_STOP off
INSERT INTO venue_roles VALUES ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','staff');
-- service role: free
RESET request.jwt.claim.role;
INSERT INTO bookings(id,venue_id,user_id,final_price) VALUES ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1',80000);
INSERT INTO members(id,user_id,venue_id) VALUES ('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1');
\echo '--- service role ok above'
SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='00000000-0000-0000-0000-0000000000c1';
\echo 'T1 user insert booking -> expect ERROR'
INSERT INTO bookings(venue_id,user_id,final_price) VALUES ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1',10000);
\echo 'T2 user set paid -> expect ERROR'
UPDATE bookings SET status='confirmed' WHERE id='11111111-1111-1111-1111-111111111111';
\echo 'T3 user change price -> expect ERROR'
UPDATE bookings SET final_price=1 WHERE id='11111111-1111-1111-1111-111111111111';
\echo 'T4 user cancel own pending -> expect UPDATE 1'
UPDATE bookings SET status='cancelled' WHERE id='11111111-1111-1111-1111-111111111111';
\echo 'T5 user insert member active -> expect ERROR'
INSERT INTO members(user_id,venue_id,status) VALUES ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active');
\echo 'T6 user freeze own member -> expect UPDATE 1'
UPDATE members SET status='frozen', frozen_until=now() WHERE id='22222222-2222-2222-2222-222222222222';
\echo 'T7 user extend end_date -> expect ERROR'
UPDATE members SET end_date='2099-01-01' WHERE id='22222222-2222-2222-2222-222222222222';
\echo 'T8 user write visit package -> expect ERROR'
INSERT INTO member_visit_packages(member_id,remaining_visits) VALUES ('22222222-2222-2222-2222-222222222222',99);
RESET request.jwt.claim.role;
UPDATE members SET status='pending' WHERE id='22222222-2222-2222-2222-222222222222';
SET request.jwt.claim.role='authenticated';
\echo 'T9 user activates pending member -> expect ERROR'
UPDATE members SET status='active' WHERE id='22222222-2222-2222-2222-222222222222';
\echo 'T10 staff inserts booking and member -> expect INSERT 0 1 twice'
SET request.jwt.claim.sub='00000000-0000-0000-0000-0000000000b1';
INSERT INTO bookings(venue_id,user_id,final_price) VALUES ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1',50000);
INSERT INTO members(user_id,venue_id,status) VALUES ('00000000-0000-0000-0000-0000000000c9','00000000-0000-0000-0000-0000000000a1','active');

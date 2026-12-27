-- Run against a migrated and seeded database. Everything is rolled back.
BEGIN;
INSERT INTO customers (id, first_name, last_name, phone)
VALUES ('00000000-0000-4000-8000-0000000000c1', 'Test', 'Customer', '000');

CREATE FUNCTION pg_temp.book(ref text, starts timestamptz, ends timestamptz) RETURNS void
LANGUAGE sql AS $$
  INSERT INTO appointments (reference, customer_id, barber_id, service_id, starts_at, ends_at, price_cents)
  SELECT ref, '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000001',
         id, starts, ends, price_cents FROM services WHERE name = 'Haircut';
$$;

DO $$
BEGIN
  PERFORM pg_temp.book('A', '2027-01-04 10:00+02', '2027-01-04 10:30+02');
  BEGIN
    PERFORM pg_temp.book('B', '2027-01-04 10:15+02', '2027-01-04 10:45+02');
    RAISE EXCEPTION 'FAIL: overlapping booking was accepted';
  EXCEPTION WHEN exclusion_violation THEN
    RAISE NOTICE 'PASS: overlap rejected';
  END;

  PERFORM pg_temp.book('C', '2027-01-04 10:30+02', '2027-01-04 11:00+02');
  RAISE NOTICE 'PASS: back-to-back accepted';

  UPDATE appointments SET status = 'CANCELLED' WHERE reference = 'A';
  PERFORM pg_temp.book('D', '2027-01-04 10:00+02', '2027-01-04 10:30+02');
  RAISE NOTICE 'PASS: cancelled time can be rebooked';

  BEGIN
    UPDATE appointments SET starts_at = '2027-01-04 10:15+02' WHERE reference = 'C';
    RAISE EXCEPTION 'FAIL: overlapping reschedule was accepted';
  EXCEPTION WHEN exclusion_violation THEN
    RAISE NOTICE 'PASS: overlapping reschedule rejected';
  END;
END $$;
ROLLBACK;

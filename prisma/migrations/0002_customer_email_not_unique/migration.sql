-- Online bookings are anonymous, so one email may have several customer records.
DROP INDEX "customers_email_key";
CREATE INDEX "customers_email_idx" ON customers(email);

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE "Role" AS ENUM ('ADMIN','BARBER');
CREATE TYPE "AppointmentStatus" AS ENUM ('PENDING','CONFIRMED','COMPLETED','CANCELLED','NO_SHOW');
CREATE TYPE "NotificationType" AS ENUM ('CONFIRMATION','ADMIN_ALERT','CANCELLATION','RESCHEDULE','REMINDER');
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED','SENT','FAILED');

CREATE TABLE users (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  email text NOT NULL,
  password_hash text NOT NULL,
  role "Role" NOT NULL DEFAULT 'ADMIN',
  created_at timestamptz(3) NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "users_email_key" ON users(email);

CREATE TABLE customers (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone text NOT NULL,
  email text,
  created_at timestamptz(3) NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "customers_email_key" ON customers(email);
CREATE INDEX "customers_phone_idx" ON customers(phone);

CREATE TABLE barbers (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  name text NOT NULL,
  bio text NOT NULL DEFAULT '',
  photo_url text,
  active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX "barbers_user_id_key" ON barbers(user_id);

CREATE TABLE services (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  duration_min integer NOT NULL CHECK (duration_min BETWEEN 5 AND 480),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX "services_name_key" ON services(name);

CREATE TABLE appointments (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  reference text NOT NULL,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  barber_id uuid NOT NULL REFERENCES barbers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  starts_at timestamptz(3) NOT NULL,
  ends_at timestamptz(3) NOT NULL,
  status "AppointmentStatus" NOT NULL DEFAULT 'CONFIRMED',
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  updated_at timestamptz(3) NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  -- One barber can never hold two overlapping live appointments,
  -- even when two requests arrive at the same moment.
  CONSTRAINT appointments_no_overlap EXCLUDE USING gist (
    barber_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status IN ('PENDING','CONFIRMED','COMPLETED'))
);
CREATE UNIQUE INDEX "appointments_reference_key" ON appointments(reference);
CREATE INDEX "appointments_barber_id_starts_at_idx" ON appointments(barber_id, starts_at);
CREATE INDEX "appointments_customer_id_idx" ON appointments(customer_id);
CREATE INDEX "appointments_status_starts_at_idx" ON appointments(status, starts_at);

CREATE TABLE working_hours (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  barber_id uuid NOT NULL REFERENCES barbers(id) ON DELETE CASCADE ON UPDATE CASCADE,
  weekday integer NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_min integer NOT NULL CHECK (start_min >= 0),
  end_min integer NOT NULL CHECK (end_min <= 1440),
  CHECK (end_min > start_min)
);
CREATE UNIQUE INDEX "working_hours_barber_id_weekday_start_min_key" ON working_hours(barber_id, weekday, start_min);

CREATE TABLE barber_breaks (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  barber_id uuid NOT NULL REFERENCES barbers(id) ON DELETE CASCADE ON UPDATE CASCADE,
  weekday integer NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_min integer NOT NULL CHECK (start_min >= 0),
  end_min integer NOT NULL CHECK (end_min <= 1440),
  CHECK (end_min > start_min)
);
CREATE INDEX "barber_breaks_barber_id_weekday_idx" ON barber_breaks(barber_id, weekday);

CREATE TABLE time_off (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  barber_id uuid REFERENCES barbers(id) ON DELETE CASCADE ON UPDATE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  reason text NOT NULL DEFAULT '',
  CHECK (end_date >= start_date)
);
CREATE INDEX "time_off_start_date_end_date_idx" ON time_off(start_date, end_date);

CREATE TABLE blocked_slots (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  barber_id uuid NOT NULL REFERENCES barbers(id) ON DELETE CASCADE ON UPDATE CASCADE,
  starts_at timestamptz(3) NOT NULL,
  ends_at timestamptz(3) NOT NULL,
  reason text NOT NULL DEFAULT '',
  CHECK (ends_at > starts_at)
);
CREATE INDEX "blocked_slots_barber_id_starts_at_idx" ON blocked_slots(barber_id, starts_at);

CREATE TABLE reviews (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL ON UPDATE CASCADE,
  author_name text NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body text NOT NULL,
  approved boolean NOT NULL DEFAULT false,
  created_at timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE business_settings (
  id integer NOT NULL DEFAULT 1 PRIMARY KEY CHECK (id = 1),
  shop_name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  time_zone text NOT NULL DEFAULT 'Europe/Sofia',
  currency text NOT NULL DEFAULT 'EUR',
  slot_interval_min integer NOT NULL DEFAULT 15 CHECK (slot_interval_min > 0),
  min_notice_min integer NOT NULL DEFAULT 120 CHECK (min_notice_min >= 0),
  max_advance_days integer NOT NULL DEFAULT 60 CHECK (max_advance_days > 0),
  cancel_notice_min integer NOT NULL DEFAULT 1440 CHECK (cancel_notice_min >= 0),
  reminder_hours_before integer NOT NULL DEFAULT 24 CHECK (reminder_hours_before > 0)
);

CREATE TABLE email_notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE CASCADE ON UPDATE CASCADE,
  type "NotificationType" NOT NULL,
  recipient text NOT NULL,
  status "NotificationStatus" NOT NULL DEFAULT 'QUEUED',
  send_at timestamptz(3) NOT NULL DEFAULT now(),
  sent_at timestamptz(3),
  error text
);
CREATE INDEX "email_notifications_status_send_at_idx" ON email_notifications(status, send_at);

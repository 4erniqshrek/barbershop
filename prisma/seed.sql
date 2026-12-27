-- Starting data for Oreshkov.
INSERT INTO business_settings (id, shop_name, phone, address, slot_interval_min)
VALUES (1, 'Oreshkov', '0896850811', 'Vasil Levski', 30)
ON CONFLICT (id) DO NOTHING;

INSERT INTO services (name, name_bg, description, description_bg, duration_min, price_cents, sort_order)
VALUES ('Haircut', 'Подстригване', 'Standard haircut.', 'Класическо подстригване.', 30, 1000, 1)
ON CONFLICT (name) DO NOTHING;

INSERT INTO barbers (id, name, name_bg)
VALUES ('00000000-0000-4000-8000-000000000001', 'Ivaylo', 'Ивайло')
ON CONFLICT (id) DO NOTHING;

-- Monday to Saturday, 07:00-20:00, no break.
INSERT INTO working_hours (barber_id, weekday, start_min, end_min)
SELECT '00000000-0000-4000-8000-000000000001', d, 420, 1200 FROM generate_series(1, 6) d
ON CONFLICT DO NOTHING;

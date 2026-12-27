-- Development data. Prices are examples in euro cents; change them to your own.
INSERT INTO business_settings (id, shop_name) VALUES (1, 'Your Barber Shop')
ON CONFLICT (id) DO NOTHING;

INSERT INTO services (name, description, duration_min, price_cents, sort_order) VALUES
  ('Haircut', 'Standard haircut.', 30, 1500, 1),
  ('Haircut + Beard Trim', 'Haircut and beard styling.', 60, 2300, 2),
  ('Haircut + Shave', 'Haircut with a traditional or modern shave.', 60, 2500, 3),
  ('Beard Trim', 'Beard shaping and trimming.', 30, 1000, 4),
  ('Traditional Hot Towel Shave', 'Professional shaving experience.', 30, 1500, 5),
  ('Kids Haircut', 'Haircut for children.', 30, 1200, 6),
  ('Hair Wash & Styling', 'Wash and finish.', 20, 800, 7)
ON CONFLICT (name) DO NOTHING;

INSERT INTO barbers (id, name, bio)
VALUES ('00000000-0000-4000-8000-000000000001', 'Sample Barber', 'Replace with a real profile.')
ON CONFLICT (id) DO NOTHING;

-- Monday to Saturday, 10:00-19:00, lunch 13:00-14:00.
INSERT INTO working_hours (barber_id, weekday, start_min, end_min)
SELECT '00000000-0000-4000-8000-000000000001', d, 600, 1140 FROM generate_series(1, 6) d
ON CONFLICT DO NOTHING;

INSERT INTO barber_breaks (barber_id, weekday, start_min, end_min)
SELECT '00000000-0000-4000-8000-000000000001', d, 780, 840 FROM generate_series(1, 6) d
WHERE NOT EXISTS (SELECT 1 FROM barber_breaks WHERE weekday = d
  AND barber_id = '00000000-0000-4000-8000-000000000001');

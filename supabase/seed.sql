-- seed.sql
-- Idempotent baseline configuration and default service catalog for Hypergloss.

INSERT INTO public.shop_settings (id, shop_name, currency_code, locale, timezone, tax_rate_pct)
VALUES (true, 'Hypergloss Car Wash', 'INR', 'en-IN', 'Asia/Kolkata', 0.00)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.services (name, description, category, base_price, estimated_minutes, is_active)
VALUES
  ('Express Foam Wash', 'High-pressure pre-rinse, snow foam bath, wheel clean, and microfiber dry.', 'exterior', 399.00, 25, true),
  ('Interior Deep Vacuum & Wipe', 'Full cabin vacuum, dashboard conditioning, door panels, and interior glass.', 'interior', 599.00, 35, true),
  ('Hypergloss Full Detail', 'Complete exterior wash, clay bar decontamination, interior deep clean, and carnauba wax.', 'full_detail', 1999.00, 120, true),
  ('Ceramic Spray Sealant', 'Hydrophobic SiO2 paint protection boosting gloss and water beading for up to 6 months.', 'coating', 1299.00, 45, true),
  ('Engine Bay Degrease & Dress', 'Safe low-pressure engine bay degreasing and satin trim dressing.', 'addon', 499.00, 25, true),
  ('Headlight Restoration', 'Multi-stage wet sanding, compounding, and UV clear coat protection.', 'addon', 699.00, 40, true)
ON CONFLICT DO NOTHING;


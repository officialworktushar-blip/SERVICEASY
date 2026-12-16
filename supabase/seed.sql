insert into public.ambulance_categories (name, slug, description, icon, base_price, per_km_price, is_active, is_enquiry_only, sort_order)
values
  ('Basic Life Support (BLS)', 'bls', 'Oxygen, stretcher and trained paramedic for routine emergencies.', 'heart-pulse', 499, 12, true, false, 1),
  ('Advanced Life Support (ALS)', 'als', 'Advanced cardiac care with monitored drugs and equipment.', 'activity', 899, 16, true, false, 2),
  ('ICU / Ventilator Ambulance', 'icu-ventilator', 'Fully equipped ICU with ventilator and critical care support.', 'wind', 1499, 22, true, false, 3),
  ('Patient Transport', 'patient-transport', 'Non-emergency transport for appointments, discharge and transfers.', 'truck', 399, 10, true, false, 4),
  ('Neonatal / Infant Ambulance', 'neonatal-infant', 'Temperature-controlled care for newborns and infants.', 'baby', 1299, 20, true, false, 5),
  ('Freezer / Mortuary Van', 'freezer-mortuary', 'Refrigerated body transport with respectful handling.', 'snowflake', 1199, 18, true, false, 6)
on conflict (slug) do nothing;

insert into public.settings (key, value, description)
values
  ('booking_fee', '{"amount": 49}'::jsonb, 'Fixed booking fee in INR charged before dispatch.'),
  ('radii', '{"initial_km": 5, "step_km": 5, "max_km": 20, "expand_every_seconds": 60}'::jsonb, 'Dispatch search radii and expansion interval.'),
  ('notify_count', '{"count": 5}'::jsonb, 'Number of nearest responders notified at once.'),
  ('accept_timeout_seconds', '{"seconds": 60}'::jsonb, 'Time a responder has to accept before the request expires.'),
  ('support_phone', '{"number": "+910000000000"}'::jsonb, 'Customer support and emergency contact number.'),
  ('vendor_offer_count', '{"count": 5}'::jsonb, 'Number of nearest eligible vendors offered a booking at once.'),
  ('vendor_offer_timeout_seconds', '{"seconds": 60}'::jsonb, 'Time a vendor has to accept a booking offer before it expires.'),
  ('ambulance_location_fresh_seconds', '{"seconds": 120}'::jsonb, 'Maximum age of ambulance live location before dispatch falls back to station location.'),
  ('ambulance_stale_minutes', '{"minutes": 10}'::jsonb, 'Minutes without an ambulance location update before a live-tracked ambulance is marked offline.')
on conflict (key) do nothing;

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - City General Hospital, Marine Drive', 'Marine Drive, Churchgate, Mumbai 400020', '+912212345678', 'Multi-speciality', true, 18.9457, 72.8237, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - City General Hospital, Marine Drive');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Andheri Multi Speciality Hospital', 'Linking Road, Andheri West, Mumbai 400053', '+912212345679', 'Multi-speciality', true, 19.1171, 72.8466, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Andheri Multi Speciality Hospital');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Bandra Nursing Home', 'SV Road, Bandra West, Mumbai 400050', '+912212345680', 'Nursing Home', true, 19.0547, 72.8407, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Bandra Nursing Home');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Borivali Community Hospital', 'Borivali West, Mumbai 400092', '+912212345681', 'General Hospital', true, 19.2291, 72.8568, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Borivali Community Hospital');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Chembur Emergency Hospital', 'Chembur, Mumbai 400071', '+912212345682', 'Emergency Care', true, 19.0625, 72.9013, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Chembur Emergency Hospital');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Vashi Multi Speciality Hospital', 'Vashi, Navi Mumbai 400703', '+912227345678', 'Multi-speciality', true, 19.0632, 72.9987, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Vashi Multi Speciality Hospital');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Thane District Hospital', 'Thane West, Thane 400602', '+912227345679', 'Government Hospital', true, 19.1859, 72.9755, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Thane District Hospital');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Kalyan General Hospital', 'Kalyan West, Kalyan 421301', '+912512345678', 'General Hospital', true, 19.2351, 73.1302, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Kalyan General Hospital');

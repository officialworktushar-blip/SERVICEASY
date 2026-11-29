insert into public.ambulance_categories (name, slug, description, icon, base_price, per_km_price, is_active, is_enquiry_only, sort_order)
values
  ('Basic Life Support (BLS)', 'bls', 'Oxygen, stretcher and trained paramedic for routine emergencies.', 'heart-pulse', 499, 12, true, false, 1),
  ('Advanced Life Support (ALS)', 'als', 'Advanced cardiac care with monitored drugs and equipment.', 'activity', 899, 16, true, false, 2),
  ('ICU / Ventilator Ambulance', 'icu-ventilator', 'Fully equipped ICU with ventilator and critical care support.', 'wind', 1499, 22, true, false, 3),
  ('Patient Transport', 'patient-transport', 'Non-emergency transport for appointments, discharge and transfers.', 'truck', 399, 10, true, false, 4),
  ('Neonatal / Infant Ambulance', 'neonatal-infant', 'Temperature-controlled care for newborns and infants.', 'baby', 1299, 20, true, false, 5),
  ('Freezer / Mortuary Van', 'freezer-mortuary', 'Refrigerated body transport with respectful handling.', 'snowflake', 1199, 18, true, false, 6),
  ('Air Ambulance', 'air-ambulance', 'Enquiry-only air evacuation coordination. Our team will call you back.', 'plane', 0, 0, true, true, 7)
on conflict (slug) do nothing;

insert into public.settings (key, value, description)
values
  ('booking_fee', '{"amount": 49}'::jsonb, 'Fixed booking fee in INR charged before dispatch.'),
  ('radii', '{"initial_km": 5, "step_km": 5, "max_km": 20, "expand_every_seconds": 60}'::jsonb, 'Dispatch search radii and expansion interval.'),
  ('notify_count', '{"count": 5}'::jsonb, 'Number of nearest responders notified at once.'),
  ('accept_timeout_seconds', '{"seconds": 60}'::jsonb, 'Time a responder has to accept before the request expires.'),
  ('support_phone', '{"number": "+910000000000"}'::jsonb, 'Customer support and emergency contact number.')
on conflict (key) do nothing;

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Fortis Hospital, Noida', 'Sector 62, Noida, Uttar Pradesh 201309', '+911204672700', 'Multi-speciality', true, 28.6240, 77.3590, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Fortis Hospital, Noida');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Apollo Hospitals, Noida', 'Sector 26, Noida, Uttar Pradesh 201301', '+911204672000', 'Multi-speciality', true, 28.5730, 77.3240, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Apollo Hospitals, Noida');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Jaypee Hospital, Noida', 'Sector 128, Noida, Uttar Pradesh 201304', '+911204752000', 'Multi-speciality', true, 28.4750, 77.3110, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Jaypee Hospital, Noida');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Kailash Hospital, Noida', 'Sector 27, Noida, Uttar Pradesh 201301', '+911204514000', 'Multi-speciality', true, 28.5690, 77.3220, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Kailash Hospital, Noida');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Max Super Speciality Hospital, Vaishali', 'Vaishali, Ghaziabad, Uttar Pradesh 201012', '+911204771000', 'Multi-speciality', true, 28.6600, 77.3300, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Max Super Speciality Hospital, Vaishali');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Columbia Asia Hospital, Ghaziabad', 'NH-9, Ghaziabad, Uttar Pradesh 201009', '+911204788000', 'Multi-speciality', true, 28.6670, 77.4070, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Columbia Asia Hospital, Ghaziabad');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Sharda Hospital, Greater Noida', 'Knowledge Park III, Greater Noida, Uttar Pradesh 201310', '+911203890000', 'Teaching Hospital', true, 28.4720, 77.4940, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Sharda Hospital, Greater Noida');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - AIIMS, New Delhi', 'Ansari Nagar, New Delhi, Delhi 110029', '+911126588900', 'Government Hospital', true, 28.5670, 77.2100, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - AIIMS, New Delhi');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - Sir Ganga Ram Hospital, New Delhi', 'Rajender Nagar, New Delhi, Delhi 110060', '+911125780000', 'Multi-speciality', true, 28.6340, 77.1880, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - Sir Ganga Ram Hospital, New Delhi');

insert into public.hospitals (name, address, phone, type, emergency_available, lat, lng, is_active)
select 'SAMPLE - BLK Super Speciality Hospital, New Delhi', 'Pusa Road, New Delhi, Delhi 110005', '+911130430000', 'Multi-speciality', true, 28.6270, 77.1870, true
where not exists (select 1 from public.hospitals where name = 'SAMPLE - BLK Super Speciality Hospital, New Delhi');

Expected ambulance image files (place in this folder):
- bls.jpg
- als.jpg
- icu-ventilator.jpg
- patient-transport.jpg
- neonatal-infant.jpg
- freezer-mortuary.jpg
- air-ambulance.jpg

Recommended size: 800x600 (4:3), JPG or WebP with .jpg name.
Slugs must match ambulance_categories.slug in the database (see supabase/seed.sql).
If an image is missing, the home page shows a styled fallback placeholder.

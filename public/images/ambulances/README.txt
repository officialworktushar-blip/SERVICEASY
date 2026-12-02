Expected ambulance image files (place in this folder):
- bls.webp
- als.webp
- icu-ventilator.webp
- patient-transport.webp
- neonatal-infant.webp
- freezer-mortuary.webp

Recommended size: 800x600 (4:3), WebP or JPG.
Slugs must match ambulance_categories.slug in the database (see supabase/seed.sql).
If an image is missing, the home page shows a styled fallback placeholder.

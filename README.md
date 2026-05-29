# fedx shipping

This project is a Vite app backed by Supabase for production shipment data and admin activity logs. If Supabase env vars are missing, it falls back to the local demo shipment catalog.

## Run locally

1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env` and fill in Supabase values for production data.
3. Start the app:
   `npm run dev`

## Supabase setup

1. Create a Supabase project.
2. Run the SQL in `supabase.sql` in the Supabase SQL editor.
3. Add an admin user in Supabase Auth.
4. Put `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`.
5. Log in to `/admin` with the Supabase Auth admin email and password.

The public tracking page can read shipment records. Admin create/update/delete actions and admin logs require an authenticated Supabase user through row-level security.

Without Supabase env vars, the tracking page uses `src/data/demoShipments.ts` and the admin portal uses `VITE_DEMO_ADMIN_PASSWORD` or `admin123` for offline testing.

## Build

Run `npm run build` to verify the static app still compiles.

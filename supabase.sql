create table if not exists public.shipments (
  id text primary key,
  customer_name text not null,
  package_name text not null,
  origin jsonb not null,
  destination jsonb not null,
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  status text not null,
  timeline jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  shipment_id text not null,
  details text not null,
  created_at timestamptz not null default now()
);

alter table public.shipments enable row level security;
alter table public.admin_logs enable row level security;

drop policy if exists "Public can track shipments" on public.shipments;
create policy "Public can track shipments"
  on public.shipments
  for select
  using (true);

drop policy if exists "Authenticated admins can manage shipments" on public.shipments;
create policy "Authenticated admins can manage shipments"
  on public.shipments
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated admins can view logs" on public.admin_logs;
create policy "Authenticated admins can view logs"
  on public.admin_logs
  for select
  to authenticated
  using (true);

drop policy if exists "Authenticated admins can create logs" on public.admin_logs;
create policy "Authenticated admins can create logs"
  on public.admin_logs
  for insert
  to authenticated
  with check (true);

insert into public.shipments (
  id,
  customer_name,
  package_name,
  origin,
  destination,
  progress,
  status,
  timeline
) values
(
  'FX-1001',
  'Metro Auto Parts',
  'Brake Rotor Set',
  '{"lat":40.7128,"lng":-74.006,"name":"New York, USA"}',
  '{"lat":34.0522,"lng":-118.2437,"name":"Los Angeles, USA"}',
  42,
  'In Transit',
  '[{"status":"Order received","time":"08:10 AM"},{"status":"Packed for dispatch","time":"10:25 AM"},{"status":"In transit","time":"01:40 PM"},{"status":"Arriving at hub","time":"04:15 PM"}]'
),
(
  'FX-1002',
  'Northline Motors',
  'Transmission Filter Kit',
  '{"lat":51.5072,"lng":-0.1276,"name":"London, UK"}',
  '{"lat":48.8566,"lng":2.3522,"name":"Paris, France"}',
  76,
  'Cross-border transfer',
  '[{"status":"Order received","time":"08:10 AM"},{"status":"Packed for dispatch","time":"10:25 AM"},{"status":"In transit","time":"01:40 PM"},{"status":"Arriving at hub","time":"04:15 PM"}]'
),
(
  'FX-1003',
  'Cascade Fleet Supply',
  'Suspension Components',
  '{"lat":35.6762,"lng":139.6503,"name":"Tokyo, Japan"}',
  '{"lat":1.3521,"lng":103.8198,"name":"Singapore"}',
  100,
  'Delivered',
  '[{"status":"Order received","time":"08:10 AM"},{"status":"Packed for dispatch","time":"10:25 AM"},{"status":"In transit","time":"01:40 PM"},{"status":"Delivered","time":"04:15 PM"}]'
)
on conflict (id) do nothing;

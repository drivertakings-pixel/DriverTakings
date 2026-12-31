-- DriverTakings V2.7 — keep every expense, stop mileage double-counting.
-- Review, then apply once in the Supabase SQL editor for project srmcrwqvqsrjpkrymkth.
-- Safe to run more than once. Does not delete rows.
--
-- What this does:
-- 1. Allows the Costs dropdown category vehicle_finance, which the app already offers.
-- 2. Adds a dedicated mileage category for flat-rate / simplified mileage claims.
-- 3. Recategorises existing "other" rows whose description is clearly a flat-rate
--    mileage allowance. Other "other" rows are left unchanged.
-- 4. Lets the Self Assessment function read financial_settings with the service role,
--    so the saved vehicle method can drive worksheet totals.
-- 5. Records when the driver chose Mileage rate or Actual car costs.
--
-- App writes for fines now use normally_not_allowable, which the existing
-- tax_treatment check already accepts. No tax_treatment constraint change is needed.

alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check check (
  category = any (array[
    'fuel'::text,
    'car_wash'::text,
    'repairs_servicing'::text,
    'tyres'::text,
    'vehicle_rental'::text,
    'vehicle_finance'::text,
    'insurance'::text,
    'operator_platform_fees'::text,
    'payment_fees'::text,
    'phone_data'::text,
    'licensing'::text,
    'parking_tolls_business_travel'::text,
    'cleaning_supplies'::text,
    'equipment'::text,
    'apps_software'::text,
    'advertising'::text,
    'professional_accountancy'::text,
    'training'::text,
    'home_working'::text,
    'fine_penalty'::text,
    'mileage'::text,
    'other'::text
  ])
);

update public.expenses
set category = 'mileage'
where category = 'other'
  and description ~* 'flat-rate mileage allowance';

alter table public.financial_settings add column if not exists vehicle_method_chosen_at timestamptz;

grant select on table public.financial_settings to service_role;

-- Adds the new 'self_assessment' membership tier, sitting between
-- 'business' and 'mtd' -- prepares a driver's Self Assessment figures
-- (turnover + expenses grouped into HMRC's boxes) without the HMRC
-- connection/submission that 'mtd' adds on top. Sellable immediately,
-- unlike 'mtd' which stays behind the MTD_SALES_OPEN waitlist gate.
--
-- Confirmed live via the Supabase SQL editor before writing this:
-- memberships_tier_check currently reads
--   CHECK ((tier = ANY (ARRAY['free','business','mtd'])))
-- Postgres has no ALTER CONSTRAINT for CHECK, so this drops and
-- recreates it -- safe to run more than once, and safe with existing
-- rows since every current value ('free'/'business'/'mtd') stays valid.

alter table public.memberships drop constraint if exists memberships_tier_check;

alter table public.memberships
  add constraint memberships_tier_check
  check (tier = any (array['free'::text, 'business'::text, 'self_assessment'::text, 'mtd'::text]));

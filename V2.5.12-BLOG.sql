-- Founder's blog: Dave writes and publishes posts himself from
-- /app/founder/blog/ (founder-gated the same way /app/founder/ already
-- is -- protected by the functions it calls checking FOUNDER_EMAIL, not
-- by hiding the page). Published posts are readable by anyone at
-- /blog/{slug}, no login required.
--
-- This is the first table in the project granted to `anon`. Every other
-- table so far requires a logged-in session -- this one deliberately
-- doesn't, but it's scoped tight: read-only, and only rows where
-- published = true. Worth knowing that plainly rather than it being
-- buried in a migration file.
--
-- Safe to run more than once.

create table if not exists public.blog_posts (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  title         text not null,
  excerpt       text,
  body_markdown text not null,
  published     boolean not null default false,
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.blog_posts enable row level security;

drop policy if exists "Anyone can read published posts" on public.blog_posts;
create policy "Anyone can read published posts" on public.blog_posts
  for select using (published = true);

grant usage on schema public to anon;
grant select on table public.blog_posts to anon;

grant usage on schema public to authenticated;
grant select on table public.blog_posts to authenticated;

grant usage on schema public to service_role;
grant select, insert, update, delete on table public.blog_posts to service_role;

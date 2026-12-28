-- The page each ad opens, for the «صفحات الهبوط» report of Creative reporting.
-- Run once in the Supabase SQL editor, after 0005. The site works before it is
-- run, without that one report. Null = not read from Meta yet: the hourly sync
-- then reads it for the ads already here. Running it again changes nothing.

alter table public.cr_ads add column if not exists landing text;

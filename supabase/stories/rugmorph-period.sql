-- RugMorph is still a client: its card on «قصص النجاح» runs until now.
-- Run once in the Supabase SQL editor. Running it again changes nothing.

update public.success_stories
set period = 'أغسطس 2022 ← الآن'
where slug = 's3';

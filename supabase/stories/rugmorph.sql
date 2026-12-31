-- RugMorph's card on «قصص النجاح»: the work runs until now, and the card shows
-- the daily orders only. Run once in the Supabase SQL editor. Running it again
-- changes nothing.

update public.success_stories
set period = 'أغسطس 2022 ← الآن',
    metric = 'أوردر يومياً'
where slug = 's3';

-- RugMorph's card on «قصص النجاح»: the work runs until now, and the card shows
-- growth as a multiple, never the client's own figures. Run once in the
-- Supabase SQL editor. Running it again changes nothing.

update public.success_stories
set period     = 'أغسطس 2022 ← الآن',
    title      = 'شركة كبيرة شغالة من 2018، وأوردراتها بقت أكتر من 4 أضعاف في حوالي 3 سنين',
    from_value = '1x',
    to_value   = '+4x',
    metric     = 'عدد الأوردرات في الشهر · من أغسطس 2022 لنوفمبر 2025'
where slug = 's3';

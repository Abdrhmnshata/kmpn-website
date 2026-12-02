-- Adds the Gilnarosa case study to «قصص النجاح» on the live site.
-- Run once in the Supabase SQL editor. It moves every story from place 2 down
-- one, then puts Gilnarosa second, right after Tawheed. Running it again does
-- nothing (the slug is checked first).

do $$
begin
  if not exists (select 1 from public.success_stories where slug = 'gilnarosa') then
    update public.success_stories set sort_order = sort_order + 1 where sort_order >= 2;

    insert into public.success_stories
      (slug, client, country, period, title, tags, cats, from_value, to_value, metric, cover_url, href, status, sort_order)
    values
      ('gilnarosa', 'جيلناروزا · عناية طبيعية', 'مصر', 'نوفمبر 2026',
       'من 56 صفحة متفرقة لـ نظام واحد من 72 صفحة',
       '{شوبيفاي,"كتابة المحتوى"}', '{متجر}',
       '56', '72', 'صفحة منتج · محتوى جديد وتصميم موحّد لكل قسم',
       '/assets/gilnarosa/cover.webp', '/success-stories/gilnarosa', 'live', 2);
  end if;
end $$;

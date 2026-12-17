-- Opens the Surveying Experts case study on «قصص النجاح» and replaces the old
-- amounts on its card with ratios. Run once in the Supabase SQL editor, after
-- the page itself is live. Running it again changes nothing.

update public.success_stories
set client     = 'خبراء المساحة · أجهزة مساحة',
    title      = 'مبيعات شهرية أكبر 7 أضعاف في 6 شهور',
    from_value = '1x',
    to_value   = '7x',
    metric     = 'متوسط المبيعات الشهرية · والإعلانات من 19% لـ 4.6% من المبيعات',
    href       = '/success-stories/surveying-experts',
    status     = 'live'
where slug = 's2';

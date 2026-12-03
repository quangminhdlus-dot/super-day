-- Each eligible story appears once per cycle. The hash shuffles within a
-- category; interleaving the ranks avoids long runs of one category.
create or replace function public.daily_story_for_date(p_day date)
returns table (
  id text, title text, subtitle text, location_or_lifespan text,
  story_markdown text, afterthought text, sources text[],
  image_url text, image_source text, image_license text, image_credit text
)
language sql stable security invoker
set search_path = ''
as $$
  with candidates as (
    select s.id, s.title, s.subtitle, s.location_or_lifespan,
      s.story_markdown, s.afterthought, s.sources, s.display_order, s.category,
      row_number() over (
        partition by s.category order by md5('super-day-rotation-v1:' || s.id), s.id
      ) as category_rank,
      case when s.image_rights_status = 'approved' then s.image_url end as image_url,
      case when s.image_rights_status = 'approved' then s.image_source end as image_source,
      case when s.image_rights_status = 'approved' then s.image_license end as image_license,
      case when s.image_rights_status = 'approved' then s.image_credit end as image_credit
    from public.daily_stories s
    where s.visible_from <= p_day
  ), rotation as (
    select greatest(count(*), 1) as size,
      p_day - case when p_day < date '2026-12-04'
        then date '2026-11-27' else date '2026-12-04' end as day_offset
    from candidates
  )
  select c.id, c.title, c.subtitle, c.location_or_lifespan,
    c.story_markdown, c.afterthought, c.sources,
    c.image_url, c.image_source, c.image_license, c.image_credit
  from candidates c
  order by
    case when p_day < date '2026-12-04' then c.display_order else c.category_rank end,
    case when c.category = 'person' then 0 else 1 end,
    c.id
  offset (select mod(mod(day_offset, size) + size, size) from rotation)
  limit 1;
$$;

-- These four editions were reviewed against their institutional sources.
-- Vietnam's next calendar day is the start of the new public rotation.
with reviewed(id, photo, photo_source, license_url, credit, editorial_source) as (
  values
    ('DL-27', 'photos/opening/mont-saint-michel.webp',
      'https://commons.wikimedia.org/wiki/File:Mont-Saint-Michel-At-Night.jpg',
      'https://creativecommons.org/licenses/by-sa/3.0/',
      'Ảnh Lubosz · đổi kích thước và hiển thị cắt theo khung',
      'https://www.montsaintmichel.gouv.fr/le-mont-et-sa-baie/une-abbaye-millenaire'),
    ('DN-01', 'https://www.nps.gov/common/uploads/cropped_image/primary/36BD10FE-9E45-A4FD-8850AB41120EAE7D.jpg?format=webp&mode=crop&quality=90&width=600',
      'https://www.nps.gov/people/manhattan-project-pioneers-marie-curie.htm',
      'https://creativecommons.org/publicdomain/mark/1.0/',
      'Ảnh tư liệu do Cơ quan Công viên Quốc gia Hoa Kỳ cung cấp',
      'https://www.nps.gov/people/manhattan-project-pioneers-marie-curie.htm'),
    ('DN-15', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f9/Katherine_Johnson_at_NASA%2C_in_1966_-_Original.jpg/960px-Katherine_Johnson_at_NASA%2C_in_1966_-_Original.jpg',
      'https://commons.wikimedia.org/wiki/File:Katherine_Johnson_at_NASA,_in_1966_-_Original.jpg',
      'https://creativecommons.org/publicdomain/mark/1.0/',
      'Ảnh NASA, 1966',
      'https://science.nasa.gov/people/katherine-johnson/'),
    ('DN-32', 'https://www.fws.gov/sites/default/files/styles/max_1300x1300/public/images/2005-04/8515.jpg?itok=ncPGOdrP',
      'https://www.fws.gov/media/rachel-l-carson',
      'https://creativecommons.org/publicdomain/mark/1.0/',
      'Ảnh Cơ quan Cá và Động vật hoang dã Hoa Kỳ, khoảng năm 1944',
      'https://www.epa.gov/archive/epa/aboutepa/ddt-ban-takes-effect.html')
)
update public.daily_stories s
set publication_status = 'published',
    content_verified_at = now(),
    visible_from = '2026-12-04',
    image_url = reviewed.photo,
    image_source = reviewed.photo_source,
    image_license = reviewed.license_url,
    image_credit = reviewed.credit,
    image_rights_status = 'approved',
    sources = case when reviewed.editorial_source = any(s.sources) then s.sources
      else array_append(s.sources, reviewed.editorial_source) end
from reviewed
where s.id = reviewed.id and s.publication_status = 'draft'
  and btrim(s.story_markdown) <> '' and cardinality(s.sources) > 0;

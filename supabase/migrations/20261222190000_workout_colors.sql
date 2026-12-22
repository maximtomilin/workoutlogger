-- The color someone picked for a workout. The app knows the shade behind each name.
alter table public.workouts
  add column color text
    check (color in ('blue', 'green', 'red', 'violet', 'orange', 'teal', 'pink', 'slate'));

-- Give existing workouts different colors, oldest first
with numbered as (
  select id, row_number() over (partition by owner_id order by created_at, id) - 1 as n
  from public.workouts
)
update public.workouts w
set color = (array['blue', 'green', 'red', 'violet', 'orange', 'teal', 'pink', 'slate'])[numbered.n % 8 + 1]
from numbered
where numbered.id = w.id;

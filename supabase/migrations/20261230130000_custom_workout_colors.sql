-- A workout's color is one of the app's names, or any color as "#rrggbb"
alter table public.workouts
  drop constraint workouts_color_check,
  add constraint workouts_color_check check (
    color in ('blue', 'green', 'red', 'violet', 'orange', 'teal', 'pink', 'slate')
    or color ~ '^#[0-9a-f]{6}$'
  );

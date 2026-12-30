import { ApiError, found } from '../errors.ts';
import {
  type AddRoute,
  changes,
  insertInto,
  integer,
  nullableInteger,
  nullableText,
  nullableUuid,
  object,
  text,
  updateById,
  uuid,
} from './userRoutes.ts';

const workoutFields = {
  name: text,
  color: nullableText,
  folder_id: nullableUuid,
  is_temporary: { type: 'boolean' },
  rest_timer_enabled: { type: 'boolean' },
  rest_timer_seconds: integer,
};
const planFields = {
  position: integer,
  target_sets: nullableInteger,
  rep_min: nullableInteger,
  rep_max: nullableInteger,
};

// The same number as DEFAULT_TARGET_SETS in the app
const DEFAULT_TARGET_SETS = 3;

export function workoutRoutes(route: AddRoute): void {
  // A temporary workout is only listed while it is being done
  route('GET', '/workouts', {}, (tx) =>
    tx.rows(
      `select w.*, s.last_completed, s.has_active_session, e.exercise_count, e.set_count
       from public.workouts w
       cross join lateral (
         select max(completed_at) as last_completed,
           coalesce(bool_or(completed_at is null), false) as has_active_session
         from public.workout_sessions
         where workout_id = w.id
       ) s
       cross join lateral (
         select count(*) as exercise_count,
           coalesce(sum(coalesce(target_sets, $1::integer)), 0) as set_count
         from public.workout_exercises
         where workout_id = w.id
       ) e
       where not w.is_temporary or s.has_active_session
       order by w.name`,
      [DEFAULT_TARGET_SETS]
    )
  );

  route('POST', '/workouts', { status: 201, body: object(workoutFields, ['name']) }, (tx, { body }) =>
    tx.first(...insertInto('workouts', body))
  );

  route('GET', '/workouts/:id', {}, async (tx, { params }) =>
    found(await tx.first('select * from public.workouts where id = $1', [params.id]), 'workout')
  );

  route('PATCH', '/workouts/:id', { body: changes(workoutFields) }, async (tx, { params, body }) =>
    found(await tx.first(...updateById('workouts', params.id, body)), 'workout')
  );

  route('DELETE', '/workouts/:id', {}, async (tx, { params }) => {
    await tx.rows('delete from public.workouts where id = $1 returning id', [params.id]);
  });

  route('GET', '/workouts/:id/exercises', {}, (tx, { params }) =>
    tx.rows(
      `select we.*,
         to_jsonb(e) as exercise,
         o.original_exercise_id,
         to_jsonb(original) as original_exercise
       from public.workout_exercises we
       join public.exercises e on e.id = we.exercise_id
       left join public.workout_exercise_originals o on o.workout_exercise_id = we.id
       left join public.exercises original on original.id = o.original_exercise_id
       where we.workout_id = $1
       order by we.position`,
      [params.id]
    )
  );

  route(
    'POST',
    '/workouts/:id/exercises',
    { status: 201, body: object({ exercise_id: uuid, ...planFields }, ['exercise_id', 'position']) },
    (tx, { params, body }) => tx.first(...insertInto('workout_exercises', { workout_id: params.id, ...body }))
  );

  // Turns rep ranges on or off for the whole workout
  route(
    'PUT',
    '/workouts/:id/rep-ranges',
    { body: object({ enabled: { type: 'boolean' } }, ['enabled']) },
    (tx, { params, body }) =>
      tx.rows(
        'update public.workout_exercises set rep_min = $2, rep_max = $3 where workout_id = $1 returning *',
        [params.id, body.enabled ? 6 : null, body.enabled ? 10 : null]
      )
  );

  // Puts the exercises in the order of the ids, which must be all of them
  route(
    'PUT',
    '/workouts/:id/exercise-order',
    { body: object({ ids: { type: 'array', items: uuid, maxItems: 500 } }, ['ids']) },
    async (tx, { params, body }) => {
      // The lock keeps exercises from being added or moved at the same time
      found(await tx.first('select id from public.workouts where id = $1 for update', [params.id]), 'workout');
      const items = await tx.rows('select id, position from public.workout_exercises where workout_id = $1', [
        params.id,
      ]);
      const ids = new Set(body.ids.map((id: string) => id.toLowerCase()));
      if (body.ids.length !== items.length || !items.every(({ id }) => ids.has(id))) {
        throw new ApiError(409, 'This workout was changed somewhere else. Open it again and retry.');
      }

      // Two exercises can't share a position, not even halfway, so they first move out of the way
      const free = Math.max(-1, ...items.map(({ position }) => Number(position))) + 1;
      const place = (start: number) =>
        tx.rows(
          `update public.workout_exercises we
           set position = $3::integer + o.place::integer - 1
           from unnest($2::uuid[]) with ordinality as o (id, place)
           where we.id = o.id and we.workout_id = $1
           returning we.*`,
          [params.id, body.ids, start]
        );
      await place(free);
      const moved = await place(0);
      return moved.sort((a, b) => Number(a.position) - Number(b.position));
    }
  );

  // Which saved workouts each exercise is part of, oldest workout first
  route('GET', '/workout-exercises', {}, (tx) =>
    tx.rows(
      `select we.exercise_id, w.id as workout_id, w.color
       from public.workouts w
       join public.workout_exercises we on we.workout_id = w.id
       where not w.is_temporary
       order by w.created_at, w.id`
    )
  );

  route('PATCH', '/workout-exercises/:id', { body: changes(planFields) }, async (tx, { params, body }) =>
    found(await tx.first(...updateById('workout_exercises', params.id, body)), 'exercise')
  );

  route('DELETE', '/workout-exercises/:id', {}, async (tx, { params }) => {
    await tx.rows('delete from public.workout_exercises where id = $1 returning id', [params.id]);
  });
}

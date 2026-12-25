import { found } from '../errors.ts';
import { type AddRoute, changes, insertInto, integer, object, text, updateById, uuid } from './userRoutes.ts';

const weight = { type: 'number', minimum: 0, maximum: 100000 };
const limit = { type: 'string', pattern: '^[1-9][0-9]{0,3}$' };

export function sessionRoutes(route: AddRoute): void {
  // Newest first
  route(
    'GET',
    '/sessions',
    {
      querystring: object({
        status: { enum: ['active', 'completed'] },
        workout_id: uuid,
        completed_since: { type: 'string', format: 'date-time' },
        limit,
      }),
    },
    (tx, { query }) =>
      tx.rows(
        `select *
         from public.workout_sessions
         where ($1::text is null or ($1 = 'active') = (completed_at is null))
           and ($2::uuid is null or workout_id = $2)
           and ($3::timestamptz is null or completed_at >= $3)
         order by coalesce(completed_at, started_at) desc
         limit $4::integer`,
        [query.status ?? null, query.workout_id ?? null, query.completed_since ?? null, query.limit ?? null]
      )
  );

  route(
    'POST',
    '/sessions',
    { status: 201, body: object({ workout_id: uuid, workout_name: text }, ['workout_id', 'workout_name']) },
    (tx, { body }) => tx.first(...insertInto('workout_sessions', body))
  );

  route('GET', '/sessions/:id', {}, async (tx, { params }) =>
    found(await tx.first('select * from public.workout_sessions where id = $1', [params.id]), 'workout')
  );

  route('DELETE', '/sessions/:id', {}, async (tx, { params }) => {
    await tx.rows('delete from public.workout_sessions where id = $1 returning id', [params.id]);
  });

  route('POST', '/sessions/:id/complete', {}, (tx, { params }) =>
    tx.first('select * from public.complete_workout_session($1)', [params.id])
  );

  route('POST', '/sessions/:id/cancel', {}, async (tx, { params }) => {
    await tx.rows('select public.cancel_active_workout_session($1)', [params.id]);
  });

  route('GET', '/sessions/:id/sets', {}, (tx, { params }) =>
    tx.rows('select * from public.logged_sets where session_id = $1 order by exercise_id, set_number', [params.id])
  );

  route(
    'POST',
    '/sessions/:id/sets',
    {
      status: 201,
      body: object({ exercise_id: uuid, set_number: integer, reps: integer, weight_kg: weight }, [
        'exercise_id',
        'set_number',
        'reps',
        'weight_kg',
      ]),
    },
    (tx, { params, body }) => tx.first(...insertInto('logged_sets', { session_id: params.id, ...body }))
  );

  route(
    'PATCH',
    '/sets/:id',
    { body: changes({ reps: integer, weight_kg: weight }) },
    async (tx, { params, body }) => found(await tx.first(...updateById('logged_sets', params.id, body)), 'set')
  );

  route('DELETE', '/sets/:id', {}, async (tx, { params }) => {
    await tx.rows('delete from public.logged_sets where id = $1 returning id', [params.id]);
  });

  route('GET', '/sessions/:id/swaps', {}, (tx, { params }) =>
    tx.rows(
      `select s.workout_exercise_id, s.replacement_exercise_id, to_jsonb(e) as exercise
       from public.session_exercise_swaps s
       join public.exercises e on e.id = s.replacement_exercise_id
       where s.session_id = $1`,
      [params.id]
    )
  );

  route(
    'PUT',
    '/sessions/:id/swaps/:workoutExerciseId',
    { body: object({ replacement_exercise_id: uuid }, ['replacement_exercise_id']) },
    async (tx, { params, body }) => {
      await tx.rows(
        `insert into public.session_exercise_swaps (session_id, workout_exercise_id, replacement_exercise_id)
         values ($1, $2, $3)
         on conflict (session_id, workout_exercise_id)
           do update set replacement_exercise_id = excluded.replacement_exercise_id
         returning session_id`,
        [params.id, params.workoutExerciseId, body.replacement_exercise_id]
      );
    }
  );

  // Finished sessions with their sets, newest first, for the History export
  route('GET', '/export', { querystring: object({ workout_id: uuid, limit }) }, (tx, { query }) =>
    tx.rows(
      `select ws.id, ws.workout_id, ws.started_at, ws.completed_at, ws.workout_name,
         (
           select jsonb_build_object('name', w.name, 'color', w.color)
           from public.workouts w
           where w.id = ws.workout_id
         ) as workout,
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'exercise_id', ls.exercise_id,
             'set_number', ls.set_number,
             'reps', ls.reps,
             'weight_kg', ls.weight_kg,
             'completed_at', ls.completed_at,
             'exercise', jsonb_build_object('name', e.name, 'muscle_target', e.muscle_target)
           ))
           from public.logged_sets ls
           join public.exercises e on e.id = ls.exercise_id
           where ls.session_id = ws.id
         ), '[]') as logged_sets
       from public.workout_sessions ws
       where ws.completed_at is not null
         and ($1::uuid is null or ws.workout_id = $1)
       order by ws.completed_at desc
       limit $2::integer`,
      [query.workout_id ?? null, query.limit ?? '100']
    )
  );
}

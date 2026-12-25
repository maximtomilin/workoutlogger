import { ApiError, found } from '../errors.ts';
import { type AddRoute, changes, insertInto, nullableText, object, text, updateById, uuid } from './userRoutes.ts';

const fields = { name: text, muscle_target: text, external_id: nullableText };

export function exerciseRoutes(route: AddRoute): void {
  route('GET', '/exercises', { querystring: object({ search: text }) }, (tx, { query }) =>
    tx.rows(
      `select * from public.exercises
       where $1::text is null or strpos(lower(name), lower($1)) > 0
       order by name`,
      [query.search ?? null]
    )
  );

  route('POST', '/exercises', { status: 201, body: object(fields, ['name', 'muscle_target']) }, (tx, { body }) =>
    tx.first(...insertInto('exercises', body))
  );

  route('GET', '/exercises/:id', {}, async (tx, { params }) =>
    found(await tx.first('select * from public.exercises where id = $1', [params.id]), 'exercise')
  );

  route('PATCH', '/exercises/:id', { body: changes(fields) }, async (tx, { params, body }) =>
    found(await tx.first(...updateById('exercises', params.id, body)), 'exercise')
  );

  // Refuses when the exercise has logged sets, so past workouts are never silently changed
  route('DELETE', '/exercises/:id', {}, async (tx, { params }) => {
    const { count } = (await tx.first(
      'select count(*)::integer as count from public.logged_sets where exercise_id = $1',
      [params.id]
    )) as { count: number };
    if (count > 0) {
      throw new ApiError(
        409,
        `This exercise is in ${count} logged ${count === 1 ? 'set' : 'sets'} in your history, so it can't be deleted. Remove those workouts from History first.`
      );
    }
    await tx.rows('delete from public.workout_exercises where exercise_id = $1 returning id', [params.id]);
    await tx.rows('delete from public.exercises where id = $1 returning id', [params.id]);
  });

  // Every logged set of the exercise, oldest first, for its chart
  route('GET', '/exercises/:id/sets', {}, (tx, { params }) =>
    tx.rows(
      `select session_id, weight_kg, reps, completed_at
       from public.logged_sets
       where exercise_id = $1
       order by completed_at`,
      [params.id]
    )
  );

  // The sets from the last session with this exercise, to fill in the logging screen
  route(
    'GET',
    '/exercises/:id/last-sets',
    { querystring: object({ exclude_session_id: uuid }) },
    (tx, { params, query }) =>
      tx.rows(
        `select *
         from public.logged_sets
         where exercise_id = $1
           and session_id = (
             select session_id
             from public.logged_sets
             where exercise_id = $1 and ($2::uuid is null or session_id <> $2)
             order by completed_at desc
             limit 1
           )
         order by set_number`,
        [params.id, query.exclude_session_id ?? null]
      )
  );
}

import { type AddRoute, nullableInteger, object, text } from './userRoutes.ts';

// Friends, screen name and streak. The rules are in the database functions.
export function friendRoutes(route: AddRoute): void {
  route('GET', '/profile', {}, (tx) =>
    tx.first('select public.get_my_friend_code() as friend_code, public.get_my_display_name() as display_name')
  );

  route(
    'PUT',
    '/profile/display-name',
    { body: object({ display_name: text }, ['display_name']) },
    async (tx, { body }) => {
      await tx.rows('select public.save_my_display_name($1)', [body.display_name]);
    }
  );

  route('GET', '/friends', {}, (tx) => tx.rows('select * from public.list_my_friends()'));

  route('GET', '/friend-requests', {}, (tx) => tx.rows('select * from public.list_friend_requests()'));

  route(
    'POST',
    '/friend-requests',
    { body: object({ friend_code: text }, ['friend_code']) },
    async (tx, { body }) => {
      await tx.rows('select public.send_friend_request($1)', [body.friend_code]);
    }
  );

  route(
    'POST',
    '/friend-requests/:id/respond',
    { body: object({ accept: { type: 'boolean' } }, ['accept']) },
    async (tx, { params, body }) => {
      await tx.rows('select public.respond_to_friend_request($1, $2)', [params.id, body.accept]);
    }
  );

  // Also saves the time zone, which friends' view of the streak uses
  route('GET', '/streak', { querystring: object({ timezone: text }, ['timezone']) }, (tx, { query }) =>
    tx.first('select * from public.get_my_streak($1)', [query.timezone])
  );

  route(
    'PUT',
    '/streak',
    {
      body: object(
        {
          goal_mode: text,
          days_of_week: { type: 'array', maxItems: 7, items: { type: 'integer', minimum: 1, maximum: 7 } },
          weekly_goal: { ...nullableInteger, maximum: 7 },
          timezone: text,
        },
        ['goal_mode', 'days_of_week', 'weekly_goal', 'timezone']
      ),
    },
    async (tx, { body }) => {
      await tx.rows('select public.save_streak_settings($1, $2, $3, $4)', [
        body.goal_mode,
        body.days_of_week,
        body.weekly_goal,
        body.timezone,
      ]);
    }
  );
}

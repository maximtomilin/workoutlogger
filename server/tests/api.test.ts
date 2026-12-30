import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db.ts';
import { type Client, openApp, openTestDatabase, send, signUp } from './helpers.ts';

let db: Db;
let app: FastifyInstance;
let me: Client;
let other: Client;
let people = 0;

beforeAll(async () => {
  db = await openTestDatabase();
});
beforeEach(async () => {
  app = await openApp(db);
  me = await signUp(app, `test.user${++people}@example.com`);
  other = await signUp(app, `other.user${people}@example.com`);
});
afterAll(async () => {
  await app.close();
  await db.close();
});

// A workout with two exercises, and a third exercise that isn't in it
async function createPlan(user: Client) {
  const exercise = (name: string) => user.ok('POST', '/exercises', { name, muscle_target: 'chest' });
  const [bench, fly, dips] = [await exercise('Bench press'), await exercise('Fly'), await exercise('Dips')];
  const workout = await user.ok('POST', '/workouts', { name: 'Push', color: 'blue' });
  const add = (id: string, position: number, target_sets?: number) =>
    user.ok('POST', `/workouts/${workout.id}/exercises`, { exercise_id: id, position, target_sets });
  const items = [await add(bench.id, 0, 4), await add(fly.id, 1)];
  return { bench, fly, dips, workout, items };
}

async function doWorkout(user: Client, plan: Awaited<ReturnType<typeof createPlan>>, weights: number[]) {
  const session = await user.ok('POST', '/sessions', { workout_id: plan.workout.id, workout_name: 'Push' });
  for (const [i, weight_kg] of weights.entries()) {
    await user.ok('POST', `/sessions/${session.id}/sets`, {
      exercise_id: plan.bench.id,
      set_number: i + 1,
      reps: 8,
      weight_kg,
    });
  }
  return session;
}

describe('workouts', () => {
  it('lists a workout with its size and state, before, during and after doing it', async () => {
    const plan = await createPlan(me);
    const summary = async () => (await me.ok('GET', '/workouts'))[0];
    // The exercise without a target counts as 3 sets
    expect(await summary()).toMatchObject({
      name: 'Push', exercise_count: 2, set_count: 7, last_completed: null, has_active_session: false,
    });

    const session = await doWorkout(me, plan, [60, 62.5]);
    expect((await summary()).has_active_session).toBe(true);
    const done = await me.ok('POST', `/sessions/${session.id}/complete`);
    expect(await summary()).toMatchObject({ last_completed: done.completed_at, has_active_session: false });

    expect(await me.ok('GET', '/sessions?status=active')).toEqual([]);
    expect(await me.ok('GET', `/sessions?status=completed&workout_id=${plan.workout.id}&limit=1`)).toEqual([done]);
    expect(await me.ok('GET', '/sessions?completed_since=2999-01-01T00:00:00.000Z')).toEqual([]);
  });

  it('sends dates and weights the way Supabase did', async () => {
    const session = await doWorkout(me, await createPlan(me), [62.5]);
    const [set] = await me.ok('GET', `/sessions/${session.id}/sets`);
    expect(set.weight_kg).toBe(62.5);
    expect(set.completed_at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?\+00:00$/);
  });

  it('edits and removes exercises in a plan', async () => {
    const { workout, items, bench } = await createPlan(me);
    await me.ok('PATCH', `/workout-exercises/${items[1].id}`, { target_sets: 5 });
    const ranges = await me.ok('PUT', `/workouts/${workout.id}/rep-ranges`, { enabled: true });
    expect(ranges).toMatchObject([{ rep_min: 6, rep_max: 10 }, { rep_min: 6, rep_max: 10 }]);
    await me.ok('PUT', `/workouts/${workout.id}/rep-ranges`, { enabled: false });

    const list = await me.ok('GET', `/workouts/${workout.id}/exercises`);
    expect(list).toMatchObject([
      { target_sets: 4, rep_min: null, exercise: { name: 'Bench press' }, original_exercise: null },
      { target_sets: 5, exercise: { name: 'Fly' } },
    ]);
    await me.ok('DELETE', `/workout-exercises/${items[1].id}`);
    expect(await me.ok('GET', '/workout-exercises')).toEqual([
      { exercise_id: bench.id, workout_id: workout.id, color: 'blue' },
    ]);
    expect((await me.ok('PATCH', `/workouts/${workout.id}`, { color: '#ffe100' })).color).toBe('#ffe100');
    expect((await me.ok('PATCH', `/workouts/${workout.id}`, { name: 'Pull', color: null })).name).toBe('Pull');
  });

  it('puts the exercises of a workout in another order', async () => {
    const { workout, items, dips } = await createPlan(me);
    items.push(await me.ok('POST', `/workouts/${workout.id}/exercises`, { exercise_id: dips.id, position: 7 }));
    const [bench, fly, last] = items.map((i) => i.id);
    const order = (ids: string[]) => me.call('PUT', `/workouts/${workout.id}/exercise-order`, { ids });
    const saved = async () => (await me.ok('GET', `/workouts/${workout.id}/exercises`)).map((i: any) => i.id);

    const { body } = await order([last, bench, fly]);
    expect(body).toMatchObject([
      { id: last, position: 0 }, { id: bench, position: 1, target_sets: 4 }, { id: fly, position: 2 },
    ]);
    expect(await saved()).toEqual([last, bench, fly]);

    // A list that doesn't match the workout changes nothing
    for (const ids of [[bench, fly], [bench, fly, fly], [bench, fly, last, randomUUID()], []]) {
      expect((await order(ids)).status).toBe(409);
    }
    expect((await other.call('PUT', `/workouts/${workout.id}/exercise-order`, { ids: [bench, fly, last] })).status).toBe(404);
    expect(await saved()).toEqual([last, bench, fly]);
    await me.ok('POST', `/workouts/${workout.id}/exercises`, { exercise_id: dips.id, position: 3 });
  });

  it('keeps a swap for the plan when the workout is finished', async () => {
    const { workout, items, dips } = await createPlan(me);
    const session = await me.ok('POST', '/sessions', { workout_id: workout.id, workout_name: 'Push' });
    const swap = `/sessions/${session.id}/swaps/${items[1].id}`;
    await me.ok('PUT', swap, { replacement_exercise_id: dips.id });
    await me.ok('PUT', swap, { replacement_exercise_id: dips.id }); // choosing again is fine
    expect(await me.ok('GET', `/sessions/${session.id}/swaps`)).toMatchObject([{ exercise: { name: 'Dips' } }]);
    await me.ok('POST', `/sessions/${session.id}/complete`);
    expect((await me.ok('GET', `/workouts/${workout.id}/exercises`))[1]).toMatchObject({
      exercise: { name: 'Dips' },
      original_exercise: { name: 'Fly' },
    });
  });

  it('removes a temporary workout after it is cancelled', async () => {
    const workout = await me.ok('POST', '/workouts', { name: 'Quick', is_temporary: true });
    const session = await me.ok('POST', '/sessions', { workout_id: workout.id, workout_name: 'Quick' });
    expect(await me.ok('GET', '/workouts')).toHaveLength(1);
    await me.ok('POST', `/sessions/${session.id}/cancel`);
    expect((await me.call('GET', `/workouts/${workout.id}`)).status).toBe(404);
  });
});

describe('folders', () => {
  const folderOf = async (id: string) => (await me.ok('GET', `/workouts/${id}`)).folder_id;

  it('group workouts, and a workout moves when it is put in another one', async () => {
    const [push, pull, upper] = await Promise.all(
      ['Push', 'Pull', 'Upper'].map((name) => me.ok('POST', '/workouts', { name }))
    );
    const split = await me.ok('POST', '/workout-folders', { name: 'Push pull', workout_ids: [push.id, pull.id] });
    const halves = await me.ok('POST', '/workout-folders', { name: 'Halves', workout_ids: [upper.id, pull.id] });
    expect((await me.ok('GET', '/workout-folders')).map((f: { name: string }) => f.name)).toEqual(['Halves', 'Push pull']);
    expect([await folderOf(push.id), await folderOf(pull.id)]).toEqual([split.id, halves.id]);

    await me.ok('PUT', `/workout-folders/${split.id}`, { name: 'PPL', workout_ids: [pull.id] });
    expect([await folderOf(push.id), await folderOf(pull.id)]).toEqual([null, split.id]);
    await me.ok('PATCH', `/workouts/${push.id}`, { folder_id: split.id });
    expect((await me.ok('GET', '/workouts')).filter((w: any) => w.folder_id === split.id)).toHaveLength(2);

    await me.ok('DELETE', `/workout-folders/${split.id}`);
    expect(await folderOf(push.id)).toBeNull();
    expect((await me.ok('GET', '/sync/snapshot')).workout_folders).toMatchObject([{ name: 'Halves' }]);
  });

  it("can't reach another user's folder or workouts", async () => {
    const mine = await me.ok('POST', '/workouts', { name: 'Push' });
    const theirs = await other.ok('POST', '/workouts', { name: 'Theirs' });
    const folder = await me.ok('POST', '/workout-folders', { name: 'Split', workout_ids: [mine.id, theirs.id] });
    expect((await other.ok('GET', `/workouts/${theirs.id}`)).folder_id).toBeNull();
    expect(await other.ok('GET', '/workout-folders')).toEqual([]);

    const url = `/workout-folders/${folder.id}`;
    expect((await other.call('PATCH', `/workouts/${theirs.id}`, { folder_id: folder.id })).status).toBe(409);
    expect((await other.call('PUT', url, { name: 'x', workout_ids: [theirs.id] })).status).toBe(404);
    await other.ok('DELETE', url);
    expect(await me.ok('GET', '/workout-folders')).toMatchObject([{ name: 'Split' }]);
    expect(await folderOf(mine.id)).toBe(folder.id);
    expect((await me.call('PUT', url, { name: ' ', workout_ids: [] })).status).toBe(400);
  });
});

describe('exercises and history', () => {
  it('finds exercises by name, treating % as text', async () => {
    await createPlan(me);
    expect(await me.ok('GET', '/exercises?search=BENCH')).toHaveLength(1);
    expect(await me.ok('GET', '/exercises?search=%25')).toHaveLength(0);
  });

  it('only deletes an exercise without history', async () => {
    const plan = await createPlan(me);
    await doWorkout(me, plan, [60]);
    const refused = await me.call('DELETE', `/exercises/${plan.bench.id}`);
    expect(refused.status).toBe(409);
    expect(refused.body.message).toContain('in 1 logged set in your history');
    await me.ok('DELETE', `/exercises/${plan.fly.id}`);
    expect(await me.ok('GET', `/workouts/${plan.workout.id}/exercises`)).toHaveLength(1);
  });

  it('gives the sets for the chart, for "last time" and for the export', async () => {
    const plan = await createPlan(me);
    const first = await doWorkout(me, plan, [60, 65]);
    await me.ok('POST', `/sessions/${first.id}/complete`);
    const second = await doWorkout(me, plan, [70]);

    const weights = (sets: { weight_kg: number }[]) => sets.map((s) => s.weight_kg);
    expect(weights(await me.ok('GET', `/exercises/${plan.bench.id}/sets`))).toEqual([60, 65, 70]);
    const last = `/exercises/${plan.bench.id}/last-sets`;
    expect(weights(await me.ok('GET', last))).toEqual([70]);
    expect(weights(await me.ok('GET', `${last}?exclude_session_id=${second.id}`))).toEqual([60, 65]);

    const exported = await me.ok('GET', '/export');
    expect(exported).toHaveLength(1);
    expect(exported[0]).toMatchObject({ id: first.id, workout: { name: 'Push', color: 'blue' } });
    expect(exported[0].logged_sets[0].exercise).toEqual({ name: 'Bench press', muscle_target: 'chest' });
  });

  it('changes and removes a logged set, and deletes a session', async () => {
    const session = await doWorkout(me, await createPlan(me), [60, 65]);
    const [a, b] = await me.ok('GET', `/sessions/${session.id}/sets`);
    expect((await me.ok('PATCH', `/sets/${a.id}`, { reps: 5 })).reps).toBe(5);
    await me.ok('DELETE', `/sets/${b.id}`);
    expect(await me.ok('GET', `/sessions/${session.id}/sets`)).toHaveLength(1);
    await me.ok('DELETE', `/sessions/${session.id}`);
    expect((await me.call('GET', `/sessions/${session.id}`)).status).toBe(404);
  });
});

describe('privacy', () => {
  it("shows nothing of someone else's data and lets nobody change it", async () => {
    const plan = await createPlan(me);
    const session = await doWorkout(me, plan, [60]);
    await me.ok('PUT', `/sessions/${session.id}/swaps/${plan.items[1].id}`, { replacement_exercise_id: plan.dips.id });
    const [set] = await me.ok('GET', `/sessions/${session.id}/sets`);
    const before = await me.ok('GET', '/sync/snapshot');

    for (const url of ['/exercises', '/workouts', '/workout-exercises', '/sessions', '/export']) {
      expect(await other.ok('GET', url)).toEqual([]);
    }
    for (const rows of Object.values(await other.ok('GET', '/sync/snapshot'))) expect(rows).toEqual([]);
    for (const url of [
      `/workouts/${plan.workout.id}/exercises`,
      `/sessions/${session.id}/sets`,
      `/sessions/${session.id}/swaps`,
      `/exercises/${plan.bench.id}/sets`,
      `/exercises/${plan.bench.id}/last-sets`,
    ]) {
      expect(await other.ok('GET', url)).toEqual([]);
    }

    const mine = await createPlan(other);
    const refused: [Parameters<Client['call']>[0], string, object?][] = [
      ['GET', `/exercises/${plan.bench.id}`],
      ['GET', `/workouts/${plan.workout.id}`],
      ['GET', `/sessions/${session.id}`],
      ['PATCH', `/exercises/${plan.bench.id}`, { name: 'x' }],
      ['PATCH', `/workouts/${plan.workout.id}`, { name: 'x' }],
      ['PATCH', `/workout-exercises/${plan.items[0].id}`, { target_sets: 1 }],
      ['PATCH', `/sets/${set.id}`, { reps: 1 }],
      ['POST', `/sessions/${session.id}/complete`],
      ['POST', `/sessions/${session.id}/cancel`],
      ['POST', '/sessions', { workout_id: plan.workout.id, workout_name: 'x' }],
      ['POST', `/workouts/${plan.workout.id}/exercises`, { exercise_id: mine.bench.id, position: 9 }],
      ['POST', `/workouts/${mine.workout.id}/exercises`, { exercise_id: plan.bench.id, position: 9 }],
      ['POST', `/sessions/${session.id}/sets`, { exercise_id: mine.bench.id, set_number: 9, reps: 1, weight_kg: 1 }],
      ['PUT', `/sessions/${session.id}/swaps/${plan.items[0].id}`, { replacement_exercise_id: mine.dips.id }],
      ['POST', '/sync/session', {
        id: session.id, started_at: '2026-01-01T00:00:00Z', workout_name: 'x',
        sets: [{ id: randomUUID(), exercise_id: mine.bench.id, set_number: 9, reps: 1, weight_kg: 1 }],
      }],
    ];
    for (const [method, url, body] of refused) {
      const { status } = await other.call(method, url, body);
      expect([400, 403, 404], `${method} ${url}`).toContain(status);
    }
    // These answer as if there was nothing to delete
    await other.ok('DELETE', `/sets/${set.id}`);
    await other.ok('DELETE', `/sessions/${session.id}`);
    await other.ok('DELETE', `/workout-exercises/${plan.items[0].id}`);
    await other.ok('DELETE', `/workouts/${plan.workout.id}`);
    await other.ok('DELETE', `/exercises/${plan.fly.id}`);
    await other.ok('PUT', `/workouts/${plan.workout.id}/rep-ranges`, { enabled: true });
    await other.ok('POST', '/sync/session', { id: session.id, deleted: true });

    expect(await me.ok('GET', '/sync/snapshot')).toEqual(before);
  });

  it('refuses to create something for someone else', async () => {
    const body = { name: 'x', muscle_target: 'x', owner_id: other.id };
    expect((await me.call('POST', '/exercises', body)).status).toBe(400);
  });

  it('needs a sign-in for everything but health and signing in', async () => {
    // The routes are printed as a tree, so put the parts of each address together again
    const parents: string[] = [];
    const urls = [...app.printRoutes({ commonPrefix: false }).matchAll(/^(.*?)(\/\S*)/gm)].map(([, indent, part]) => {
      const depth = indent.length / 4 - 1;
      parents[depth] = (depth > 0 ? parents[depth - 1] : '') + part;
      return parents[depth].slice('/api'.length);
    });
    const open = urls.filter((url) => !url.startsWith('/auth') && url !== '/health');
    expect(open.length).toBeGreaterThan(20);
    for (const url of new Set(open)) {
      const path = url.replace(/:\w+/g, randomUUID());
      for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const) {
        const { status } = await send(app, method, path, { ip: `192.0.2.${people}` });
        expect([400, 401, 404], `${method} ${url}`).toContain(status);
      }
    }
  });
});

describe('friends, screen name and streak', () => {
  it('connects two people without showing their email', async () => {
    const { friend_code } = await other.ok('GET', '/profile');
    await me.ok('POST', '/friend-requests', { friend_code: friend_code.toLowerCase() });
    const [request] = await other.ok('GET', '/friend-requests');
    expect(request).toMatchObject({ direction: 'incoming', display_name: 'test.u***' });

    // Only the person who was asked can accept
    const accept = `/friend-requests/${request.request_id}/respond`;
    expect((await me.call('POST', accept, { accept: true })).status).toBe(400);
    await other.ok('POST', accept, { accept: true });
    await me.ok('PUT', '/profile/display-name', { display_name: ' Max ' });
    expect(await other.ok('GET', '/friends')).toMatchObject([{ user_id: me.id, display_name: 'Max', streak_count: 0 }]);
  });

  it("passes on the database's explanation", async () => {
    const { status, body } = await me.call('POST', '/friend-requests', { friend_code: 'nope' });
    expect([status, body.message]).toEqual([400, 'That friend code was not found.']);
  });

  it('counts a finished workout and saves the goal', async () => {
    const session = await doWorkout(me, await createPlan(me), [60]);
    await me.ok('POST', `/sessions/${session.id}/complete`);
    const goal = { goal_mode: 'scheduled_days', days_of_week: [5, 1], weekly_goal: null, timezone: 'Europe/Brussels' };
    await me.ok('PUT', '/streak', goal);
    expect(await me.ok('GET', '/streak?timezone=Europe%2FBrussels')).toEqual({
      goal_mode: 'scheduled_days', days_of_week: [1, 5], weekly_goal: 2, timezone: 'Europe/Brussels',
      streak_count: 1, workouts_this_week: 1,
    });
  });
});

describe('Android sync', () => {
  it('saves a workout once, however often it is sent', async () => {
    const plan = await createPlan(me);
    const payload = {
      id: randomUUID(), deleted: false, workout_id: plan.workout.id, workout_name: 'Push',
      started_at: '2026-12-20T10:00:00.000Z', completed_at: '2026-12-20T11:00:00.000Z',
      sets: [{
        id: randomUUID(), exercise_id: plan.bench.id, set_number: 1, reps: 8, weight_kg: 62.5,
        completed_at: '2026-12-20T10:05:00.000Z',
      }],
      removed_set_ids: [], swaps: [], exercises: [],
    };
    await me.ok('POST', '/sync/session', payload);
    await me.ok('POST', '/sync/session', payload);
    const snapshot = await me.ok('GET', '/sync/snapshot');
    expect(snapshot.workout_sessions).toMatchObject([{ id: payload.id, completed_at: '2026-12-20T11:00:00+00:00' }]);
    expect(snapshot.logged_sets).toMatchObject([{ weight_kg: 62.5 }]);
    expect(snapshot.exercises).toHaveLength(3);
  });

  it('answers 4xx to a workout that can never be saved', async () => {
    for (const body of [{}, { id: 'x' }, { id: randomUUID(), started_at: '2026-01-01', sets: 'x' }]) {
      const { status } = await me.call('POST', '/sync/session', body);
      expect(status).toBe(400);
    }
  });
});

it('refuses wrong input with a 4xx and never explains the database', async () => {
  const { workout, bench } = await createPlan(me);
  const wrong: [Parameters<Client['call']>[0], string, object?][] = [
    ['GET', '/workouts/not-an-id'],
    ['GET', '/sessions?limit=0'],
    ['POST', '/exercises', { name: null, muscle_target: 'x' }],
    ['POST', '/exercises', { name: 'a\u0000b', muscle_target: 'x' }],
    ['PATCH', `/workouts/${workout.id}`, {}],
    ['PATCH', `/workouts/${workout.id}`, { color: 'gold' }],
    ['PATCH', `/workouts/${workout.id}`, { rest_timer_seconds: 0 }],
    ['POST', `/workouts/${workout.id}/exercises`, { exercise_id: bench.id, position: 0 }],
    ['POST', `/workouts/${workout.id}/exercises`, { exercise_id: randomUUID(), position: 5 }],
    ['GET', '/nowhere'],
  ];
  for (const [method, url, body] of wrong) {
    const answer = await me.call(method, url, body);
    expect(answer.status, `${method} ${url}`).toBeGreaterThanOrEqual(400);
    expect(answer.status, `${method} ${url}`).toBeLessThan(500);
    expect(answer.body.message).not.toMatch(/constraint|relation|syntax|violates/);
  }
});

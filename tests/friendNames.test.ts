import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { asUser, openServer, OTHER_USER, USER } from './helpers';

const EMAIL = 'test.user@example.com';

let pg: PGlite;

beforeEach(async () => {
  pg = await openServer();
  await pg.query('update auth.users set email = $1 where id = $2', [EMAIL, OTHER_USER]);
});

async function sendRequest(from: string, to: string) {
  const [{ code }] = await asUser<{ code: string }>(
    pg, 'select public.get_my_friend_code() as code', [], to
  );
  await asUser(pg, 'select public.send_friend_request($1)', [code], from);
}

const listRequests = (userId = USER) =>
  asUser<{ request_id: string; display_name: string }>(
    pg, 'select * from public.list_friend_requests()', [], userId
  );

const listFriends = () =>
  asUser<{ display_name: string }>(pg, 'select * from public.list_my_friends()');

async function becomeFriends() {
  await sendRequest(OTHER_USER, USER);
  const [{ request_id }] = await listRequests();
  await asUser(pg, 'select public.respond_to_friend_request($1, true)', [request_id]);
}

describe('names of users without a screen name', () => {
  it.each([
    [EMAIL, 'test.u***'],
    ['a.very.long.address@example.com', 'a.very***'],
    ['anna@example.com', 'an***'],
    ['bob@example.com', 'bo***'],
    ['jo@example.com', 'j***'],
    ['x@example.com', '***'],
    [null, '***'],
  ])('censors %s as %s', async (email, expected) => {
    const { rows } = await pg.query<{ name: string }>('select public.mask_email($1) as name', [email]);
    expect(rows[0].name).toBe(expected);
  });

  it('never sends the full email with an incoming or outgoing request', async () => {
    await sendRequest(OTHER_USER, USER);
    const incoming = await listRequests();
    const outgoing = await listRequests(OTHER_USER);
    expect(incoming[0].display_name).toBe('test.u***');
    expect(outgoing[0].display_name).toBe('m***');
    expect(JSON.stringify([incoming, outgoing])).not.toContain('@');
  });

  it('never sends the full email in the friend list', async () => {
    await becomeFriends();
    const friends = await listFriends();
    expect(friends[0].display_name).toBe('test.u***');
    expect(JSON.stringify(friends)).not.toContain('@');
  });

  it('shows the screen name when there is one', async () => {
    await becomeFriends();
    await asUser(pg, 'select public.save_my_display_name($1)', ['Testy'], OTHER_USER);
    expect((await listFriends())[0].display_name).toBe('Testy');
  });
});

import type { UserQuery } from '../db.ts';
import { found } from '../errors.ts';
import { type AddRoute, insertInto, object, text, updateById, uuid } from './userRoutes.ts';

type FolderInput = { name: string; workout_ids: string[] };

const folder = object({ name: text, workout_ids: { type: 'array', items: uuid, maxItems: 1000 } }, [
  'name',
  'workout_ids',
]);

// Puts exactly these workouts in the folder. A workout that was in another folder moves.
async function setWorkouts(tx: UserQuery, folderId: unknown, workoutIds: string[]): Promise<void> {
  await tx.rows(
    `update public.workouts
     set folder_id = case when id = any($2::uuid[]) then $1::uuid end
     where not is_temporary and (id = any($2::uuid[]) or folder_id = $1::uuid)
     returning id`,
    [folderId, workoutIds]
  );
}

export function folderRoutes(route: AddRoute): void {
  route('GET', '/workout-folders', {}, (tx) => tx.rows('select * from public.workout_folders order by name, id'));

  route('POST', '/workout-folders', { status: 201, body: folder }, async (tx, { body }) => {
    const { name, workout_ids } = body as FolderInput;
    const created = found(await tx.first(...insertInto('workout_folders', { name })), 'folder');
    await setWorkouts(tx, created.id, workout_ids);
    return created;
  });

  route('PUT', '/workout-folders/:id', { body: folder }, async (tx, { params, body }) => {
    const { name, workout_ids } = body as FolderInput;
    const updated = found(await tx.first(...updateById('workout_folders', params.id, { name })), 'folder');
    await setWorkouts(tx, updated.id, workout_ids);
    return updated;
  });

  // The workouts in it are kept
  route('DELETE', '/workout-folders/:id', {}, async (tx, { params }) => {
    await tx.rows('delete from public.workout_folders where id = $1 returning id', [params.id]);
  });
}

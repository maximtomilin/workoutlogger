import { changeSession, getStore } from '../offline/account.android';
import type { LoggedSet, NewLoggedSet } from './../types';

// Android version: sets are saved on the phone and uploaded in the background

export async function getSetsForSession(sessionId: string): Promise<LoggedSet[]> {
  return (await getStore()).getSets(sessionId);
}

export async function logSet(set: NewLoggedSet): Promise<LoggedSet> {
  return changeSession((store) => store.logSet(set));
}

export async function updateSet(
  id: string,
  changes: Partial<Pick<LoggedSet, 'reps' | 'weight_kg'>>
): Promise<LoggedSet> {
  return changeSession((store) => store.updateSet(id, changes));
}

export async function deleteSet(id: string): Promise<void> {
  return changeSession((store) => store.deleteSet(id));
}

export async function getLastSetsForExercise(
  exerciseId: string,
  excludeSessionId?: string
): Promise<LoggedSet[]> {
  return (await getStore()).getLastSets(exerciseId, excludeSessionId);
}

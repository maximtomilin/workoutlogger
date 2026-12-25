import type { WorkoutStore } from './store';
import { OfflineError, type Remote } from './types';

// Sends every waiting session. One that the server refuses is kept and doesn't hold up the others.
export async function pushSessions(store: WorkoutStore, remote: Remote): Promise<void> {
  for (const session of await store.getPendingSessions()) {
    try {
      await remote.pushSession(session.payload);
    } catch (e) {
      if (e instanceof OfflineError) throw e;
      await store.markFailed(session.id, e instanceof Error ? e.message : 'Could not sync.');
      continue;
    }
    await store.markPushed(session);
  }
}

// Downloads fresh copies of everything
export async function pullSnapshot(store: WorkoutStore, remote: Remote): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const planRevision = store.planRevision;
    const snapshot = await remote.fetchSnapshot();
    if (await store.applySnapshot(snapshot, planRevision)) return;
  }
}

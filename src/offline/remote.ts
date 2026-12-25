import { api, ApiError } from '../lib/api';
import { OfflineError, type Remote, type SessionPayload, type Snapshot } from './types';

// No answer, an expired sign-in or a server problem: worth trying again later
function toError(e: unknown): unknown {
  if (!(e instanceof ApiError)) return e;
  const { status, message } = e;
  return status === 0 || status === 401 || status === 429 || status >= 500 ? new OfflineError(message) : e;
}

export const serverRemote: Remote = {
  async pushSession(payload: SessionPayload) {
    try {
      await api.post('/sync/session', payload);
    } catch (e) {
      throw toError(e);
    }
  },

  async fetchSnapshot() {
    try {
      return await api.get<Snapshot>('/sync/snapshot');
    } catch (e) {
      throw toError(e);
    }
  },
};

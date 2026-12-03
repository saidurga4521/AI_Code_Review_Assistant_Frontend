import api from './client';
import { ENDPOINTS } from './endpoints';

export const githubService = {
  // GET /github/connect-url
  getConnectUrl: async () => {
    const response = await api.get(ENDPOINTS.GITHUB.CONNECT_URL);
    return response.data;
  },

  // POST /github/callback
  completeCallback: async ({ installation_id, setup_action, code, state }) => {
    const payload = {
      installation_id: Number(installation_id),
    };
    if (setup_action) payload.setup_action = setup_action;
    if (code) payload.code = code;
    if (state) payload.state = state;

    const response = await api.post(ENDPOINTS.GITHUB.CALLBACK, payload);
    return response.data;
  },

  // GET /github/status
  getStatus: async () => {
    const response = await api.get(ENDPOINTS.GITHUB.STATUS);
    return response.data;
  },

  // POST /github/sync
  syncRepositories: async () => {
    const response = await api.post(ENDPOINTS.GITHUB.SYNC);
    return response.data;
  },
};

import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { githubService } from '../api/githubService';
import { logout } from './authSlice';

const initialState = {
  connected: false,
  installationId: null,
  accountLogin: null,
  accountType: null,
  manageUrl: null,
  connectedReposCount: 0,
  loadingStatus: false,
  connecting: false,
  syncing: false,
  callbackLoading: false,
  callbackResult: null,
  error: null,
  syncMessage: null,
};

// 1. Fetch GitHub installation status (GET /github/status)
export const fetchGitHubStatus = createAsyncThunk(
  'github/fetchStatus',
  async (_, { rejectWithValue }) => {
    try {
      const data = await githubService.getStatus();
      return data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.detail || 'Failed to check GitHub connection status.'
      );
    }
  }
);

// 2. Fetch GitHub App install URL (GET /github/connect-url)
export const fetchGitHubConnectUrl = createAsyncThunk(
  'github/fetchConnectUrl',
  async (_, { rejectWithValue }) => {
    try {
      const data = await githubService.getConnectUrl();
      return data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.detail || 'Failed to generate GitHub connection URL.'
      );
    }
  }
);

// 3. Complete GitHub App installation callback (POST /github/callback)
export const completeGitHubCallback = createAsyncThunk(
  'github/completeCallback',
  async (callbackParams, { rejectWithValue }) => {
    try {
      const data = await githubService.completeCallback(callbackParams);
      return data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.detail || 'Failed to finalize GitHub App connection.'
      );
    }
  }
);

// 4. Re-sync repositories from GitHub (POST /github/sync)
export const syncGitHubRepositories = createAsyncThunk(
  'github/syncRepositories',
  async (_, { dispatch, rejectWithValue }) => {
    try {
      const syncedRepos = await githubService.syncRepositories();
      // Refresh status so connected_repos_count & manage_url stay up to date
      dispatch(fetchGitHubStatus());
      return syncedRepos;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.detail || 'Failed to sync repositories from GitHub.'
      );
    }
  }
);

const githubSlice = createSlice({
  name: 'github',
  initialState,
  reducers: {
    clearGitHubError: (state) => {
      state.error = null;
    },
    clearSyncMessage: (state) => {
      state.syncMessage = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Status
      .addCase(fetchGitHubStatus.pending, (state) => {
        state.loadingStatus = true;
      })
      .addCase(fetchGitHubStatus.fulfilled, (state, action) => {
        state.loadingStatus = false;
        const payload = action.payload || {};
        state.connected = Boolean(payload.connected);
        state.installationId = payload.installation_id ?? null;
        state.accountLogin = payload.account_login ?? null;
        state.accountType = payload.account_type ?? null;
        state.manageUrl = payload.manage_url ?? null;
        state.connectedReposCount = payload.connected_repos_count ?? 0;
      })
      .addCase(fetchGitHubStatus.rejected, (state, action) => {
        state.loadingStatus = false;
        state.error = action.payload;
      })

      // Connect URL
      .addCase(fetchGitHubConnectUrl.pending, (state) => {
        state.connecting = true;
        state.error = null;
      })
      .addCase(fetchGitHubConnectUrl.fulfilled, (state) => {
        state.connecting = false;
      })
      .addCase(fetchGitHubConnectUrl.rejected, (state, action) => {
        state.connecting = false;
        state.error = action.payload;
      })

      // Callback
      .addCase(completeGitHubCallback.pending, (state) => {
        state.callbackLoading = true;
        state.error = null;
        state.callbackResult = null;
      })
      .addCase(completeGitHubCallback.fulfilled, (state, action) => {
        state.callbackLoading = false;
        const payload = action.payload || {};
        state.callbackResult = payload;
        state.connected = payload.status === 'connected';
        state.installationId = payload.installation_id ?? state.installationId;
        state.accountLogin = payload.account_login ?? state.accountLogin;
        state.connectedReposCount =
          payload.synced_repositories?.length ?? state.connectedReposCount;
      })
      .addCase(completeGitHubCallback.rejected, (state, action) => {
        state.callbackLoading = false;
        state.error = action.payload;
      })

      // Sync Repositories
      .addCase(syncGitHubRepositories.pending, (state) => {
        state.syncing = true;
        state.error = null;
        state.syncMessage = null;
      })
      .addCase(syncGitHubRepositories.fulfilled, (state, action) => {
        state.syncing = false;
        const count = Array.isArray(action.payload) ? action.payload.length : 0;
        state.connectedReposCount = count;
        state.syncMessage = `Synced ${count} ${count === 1 ? 'repository' : 'repositories'} from GitHub.`;
      })
      .addCase(syncGitHubRepositories.rejected, (state, action) => {
        state.syncing = false;
        state.error = action.payload;
      })

      // Reset on logout
      .addCase(logout, () => initialState);
  },
});

export const { clearGitHubError, clearSyncMessage } = githubSlice.actions;
export default githubSlice.reducer;

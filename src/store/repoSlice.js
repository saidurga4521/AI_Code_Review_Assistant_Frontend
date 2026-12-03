import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { repoService } from '../api/repoService';
import { extractErrorDetail } from '../api/client';
import { completeGitHubCallback, syncGitHubRepositories } from './githubSlice';
import { logout } from './authSlice';

const initialState = {
  repositories: [],
  activeRepo: null,
  loading: false,
  error: null,
};

// Helper to upsert synced GitHub repositories without clobbering manual repos
function upsertRepositories(existing, incoming) {
  if (!Array.isArray(incoming)) return existing;
  const byId = new Map(existing.map((repo) => [repo.id, repo]));
  for (const repo of incoming) {
    byId.set(repo.id, { ...byId.get(repo.id), ...repo });
  }
  return Array.from(byId.values());
}

// 1. Fetch All Repositories
export const fetchRepositories = createAsyncThunk(
  'repos/fetchAll',
  async (_, { rejectWithValue }) => {
    try {
      const data = await repoService.getRepositories();
      return data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.detail || 'Failed to load repositories.'
      );
    }
  }
);

// 2. Create/Connect Repository
export const createRepository = createAsyncThunk(
  'repos/create',
  async (repoData, { rejectWithValue }) => {
    try {
      const data = await repoService.createRepository(repoData);
      return data;
    } catch (error) {
      const detail =
        error.response?.data?.detail ||
        error.response?.data?.message ||
        (typeof error.response?.data === 'string' ? error.response.data : null);
      return rejectWithValue(
        detail || error.message || 'Failed to connect repository.'
      );
    }
  }
);

// 3. Index Repository
export const triggerIndexRepository = createAsyncThunk(
  'repos/index',
  async ({ repoId, repoPath }, { rejectWithValue }) => {
    try {
      const data = await repoService.indexRepository(repoId, repoPath);
      return { repoId, data };
    } catch (error) {
      return rejectWithValue(
        extractErrorDetail(error) || 'Failed to trigger indexing.'
      );
    }
  }
);

// 4. Delete Repository
export const deleteRepository = createAsyncThunk(
  'repos/delete',
  async (repoId, { rejectWithValue }) => {
    try {
      await repoService.deleteRepository(repoId);
      return repoId;
    } catch (error) {
      return rejectWithValue(
        extractErrorDetail(error) || 'Failed to delete repository.'
      );
    }
  }
);

const repoSlice = createSlice({
  name: 'repos',
  initialState,
  reducers: {
    setActiveRepo: (state, action) => {
      state.activeRepo = action.payload;
    },
    updateRepoStatus: (state, action) => {
      const { repoId, status } = action.payload;
      const repo = state.repositories.find((r) => r.id === repoId);
      if (repo) {
        repo.status = status;
      }
      if (state.activeRepo && state.activeRepo.id === repoId) {
        state.activeRepo.status = status;
      }
    },
    syncRepoItem: (state, action) => {
      const incoming = action.payload;
      if (!incoming?.id) return;
      const idx = state.repositories.findIndex((r) => r.id === incoming.id);
      if (idx !== -1) {
        state.repositories[idx] = { ...state.repositories[idx], ...incoming };
      } else {
        state.repositories.unshift(incoming);
      }
      if (state.activeRepo && state.activeRepo.id === incoming.id) {
        state.activeRepo = { ...state.activeRepo, ...incoming };
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Repositories
      .addCase(fetchRepositories.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchRepositories.fulfilled, (state, action) => {
        state.loading = false;
        state.repositories = action.payload || [];
        if (state.activeRepo) {
          const updated = state.repositories.find((r) => r.id === state.activeRepo.id);
          if (updated) state.activeRepo = updated;
        } else if (state.repositories.length > 0) {
          state.activeRepo = state.repositories[0];
        }
      })
      .addCase(fetchRepositories.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      // Create Repository
      .addCase(createRepository.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createRepository.fulfilled, (state, action) => {
        state.loading = false;
        state.repositories.unshift(action.payload);
        state.activeRepo = action.payload;
      })
      .addCase(createRepository.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      // Index Repository
      .addCase(triggerIndexRepository.pending, (state, action) => {
        const repoId = action.meta.arg.repoId;
        const repo = state.repositories.find((r) => r.id === repoId);
        if (repo) repo.status = 'INDEXING';
        if (state.activeRepo && state.activeRepo.id === repoId) {
          state.activeRepo.status = 'INDEXING';
        }
      })
      .addCase(triggerIndexRepository.fulfilled, (state, action) => {
        const { repoId, data } = action.payload;
        const nextStatus = data?.status || 'INDEXING';
        const repo = state.repositories.find((r) => r.id === repoId);
        if (repo) repo.status = nextStatus;
        if (state.activeRepo && state.activeRepo.id === repoId) {
          state.activeRepo.status = nextStatus;
        }
      })
      .addCase(triggerIndexRepository.rejected, (state, action) => {
        const repoId = action.meta.arg.repoId;
        const repo = state.repositories.find((r) => r.id === repoId);
        if (repo) repo.status = 'FAILED';
        if (state.activeRepo && state.activeRepo.id === repoId) {
          state.activeRepo.status = 'FAILED';
        }
        state.error = action.payload;
      })

      // Delete Repository
      .addCase(deleteRepository.fulfilled, (state, action) => {
        const deletedId = action.payload;
        state.repositories = state.repositories.filter(
          (r) => String(r.id) !== String(deletedId)
        );
        if (state.activeRepo && String(state.activeRepo.id) === String(deletedId)) {
          state.activeRepo = null;
        }
      })
      .addCase(deleteRepository.rejected, (state, action) => {
        state.error = action.payload;
      })

      // Merge synced repositories from GitHub callback
      .addCase(completeGitHubCallback.fulfilled, (state, action) => {
        const synced = action.payload?.synced_repositories;
        if (Array.isArray(synced)) {
          state.repositories = upsertRepositories(state.repositories, synced);
          if (!state.activeRepo && state.repositories.length > 0) {
            state.activeRepo = state.repositories[0];
          }
        }
      })

      // Merge synced repositories from GitHub sync
      .addCase(syncGitHubRepositories.fulfilled, (state, action) => {
        const synced = action.payload;
        if (Array.isArray(synced)) {
          state.repositories = upsertRepositories(state.repositories, synced);
          if (state.activeRepo) {
            const updated = state.repositories.find((r) => r.id === state.activeRepo.id);
            if (updated) state.activeRepo = updated;
          } else if (state.repositories.length > 0) {
            state.activeRepo = state.repositories[0];
          }
        }
      })

      // Reset on logout
      .addCase(logout, () => initialState);
  },
});

export const { setActiveRepo, updateRepoStatus, syncRepoItem } = repoSlice.actions;
export default repoSlice.reducer;

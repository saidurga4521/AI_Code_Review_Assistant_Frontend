import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import repoReducer from './repoSlice';
import githubReducer from './githubSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    repos: repoReducer,
    repo: repoReducer, // safety alias
    github: githubReducer,
  },
});

export default store;

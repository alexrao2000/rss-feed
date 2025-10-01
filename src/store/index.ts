import { configureStore } from '@reduxjs/toolkit';
import userReducer from './userSlice';
import feedsReducer from './feedsSlice';

export const store = configureStore({
  reducer: {
    user: userReducer,
    feeds: feedsReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

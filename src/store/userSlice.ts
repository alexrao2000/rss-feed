import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

interface UserState {
  isAuthenticated: boolean;
  profile: {
    name: string;
    email: string;
    picture: string;
  } | null;
  accessToken: string | null;
}

const initialState: UserState = {
  isAuthenticated: false,
  profile: null,
  accessToken: null,
};

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setUser: (state, action: PayloadAction<{ profile: UserState['profile']; accessToken: string }>) => {
      state.isAuthenticated = true;
      state.profile = action.payload.profile;
      state.accessToken = action.payload.accessToken;
    },
    logout: (state) => {
      state.isAuthenticated = false;
      state.profile = null;
      state.accessToken = null;
    },
  },
});

export const { setUser, logout } = userSlice.actions;
export default userSlice.reducer;

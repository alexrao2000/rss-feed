import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

interface Feed {
  name: string;
  url: string;
}

interface FeedsState {
  customFeeds: Feed[];
  selectedFeeds: string[];
}

const initialState: FeedsState = {
  customFeeds: [],
  selectedFeeds: [],
};

const feedsSlice = createSlice({
  name: 'feeds',
  initialState,
  reducers: {
    setCustomFeeds: (state, action: PayloadAction<Feed[]>) => {
      state.customFeeds = action.payload;
    },
    addCustomFeed: (state, action: PayloadAction<Feed>) => {
      state.customFeeds.push(action.payload);
    },
    removeCustomFeed: (state, action: PayloadAction<string>) => {
      state.customFeeds = state.customFeeds.filter(feed => feed.url !== action.payload);
    },
    setSelectedFeeds: (state, action: PayloadAction<string[]>) => {
      state.selectedFeeds = action.payload;
    },
    toggleFeedSelection: (state, action: PayloadAction<string>) => {
      const url = action.payload;
      if (state.selectedFeeds.includes(url)) {
        // Don't allow deselecting if it's the only one selected
        if (state.selectedFeeds.length > 1) {
          state.selectedFeeds = state.selectedFeeds.filter(f => f !== url);
        }
      } else {
        state.selectedFeeds.push(url);
      }
    },
  },
});

export const { setCustomFeeds, addCustomFeed, removeCustomFeed, setSelectedFeeds, toggleFeedSelection } = feedsSlice.actions;
export default feedsSlice.reducer;

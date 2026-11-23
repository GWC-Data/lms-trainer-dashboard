import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export interface UiState {
  isSidebarCollapsed: boolean;
  isMobileDrawerOpen: boolean;
}

const initialState: UiState = {
  isSidebarCollapsed: false,
  isMobileDrawerOpen: false,
};

export const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    toggleSidebar: (state) => {
      state.isSidebarCollapsed = !state.isSidebarCollapsed;
    },
    setSidebarCollapsed: (state, action: PayloadAction<boolean>) => {
      state.isSidebarCollapsed = action.payload;
    },
    toggleMobileDrawer: (state) => {
      state.isMobileDrawerOpen = !state.isMobileDrawerOpen;
    },
    setMobileDrawerOpen: (state, action: PayloadAction<boolean>) => {
      state.isMobileDrawerOpen = action.payload;
    },
  },
});

export const {
  toggleSidebar,
  setSidebarCollapsed,
  toggleMobileDrawer,
  setMobileDrawerOpen,
} = uiSlice.actions;

export default uiSlice.reducer;

import { combineReducers, configureStore } from "@reduxjs/toolkit";
import authReducer from "../../features/auth/authSlice";
import chatReducer from "../../features/chat/chatSlice";
import appReducer from "./appSlice";
import categoryReducer from "./categorySlice";
import groupReducer from "./groupSlice";

const reducers = combineReducers({
  auth: authReducer,
  app: appReducer,
  chat: chatReducer,
  category: categoryReducer,
  group: groupReducer,
});

export const store = configureStore({
  reducer: (state, action) => reducers(action.type === "auth/logout" ? undefined : state, action),
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ["persist/PERSIST"],
      },
    }),
});

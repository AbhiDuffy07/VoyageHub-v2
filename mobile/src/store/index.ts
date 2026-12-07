import { configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { authReducer } from '../features/auth/authSlice';
import { preferencesReducer } from '../features/profile/preferences';
import { api } from '../services/api';
import { catalogueApi } from '../services/catalogueApi';

export const store = configureStore({
  reducer: { [api.reducerPath]: api.reducer, [catalogueApi.reducerPath]: catalogueApi.reducer, auth: authReducer, preferences: preferencesReducer },
  middleware: getDefaultMiddleware => getDefaultMiddleware().concat(api.middleware, catalogueApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

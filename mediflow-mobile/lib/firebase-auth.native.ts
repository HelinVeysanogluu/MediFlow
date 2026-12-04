import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuth, initializeAuth } from 'firebase/auth';
// @ts-expect-error Firebase's shared declarations omit this React Native export.
import { getReactNativePersistence } from 'firebase/auth';
import { authErrorCode } from './auth-errors';
import { firebaseApp } from './firebase-app';

function getNativeAuth() {
  try {
    return initializeAuth(firebaseApp, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch (error) {
    if (authErrorCode(error) !== 'auth/already-initialized') throw error;
    return getAuth(firebaseApp);
  }
}

export const firebaseAuth = getNativeAuth();
firebaseAuth.languageCode = 'tr';

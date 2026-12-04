import { FirebaseError } from 'firebase/app';

export function authErrorCode(error: unknown) {
  return error instanceof FirebaseError ? error.code : undefined;
}

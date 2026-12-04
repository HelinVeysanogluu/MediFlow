import { sendPasswordResetEmail, type Auth } from 'firebase/auth';
import { authErrorCode } from './auth-errors';

export async function requestPasswordReset(auth: Auth, email: string) {
  try {
    await sendPasswordResetEmail(auth, email);
    return 'sent';
  } catch (error) {
    switch (authErrorCode(error)) {
      case 'auth/user-not-found':
        return 'sent';
      case 'auth/too-many-requests':
        return 'rate-limited';
      default:
        return 'failed';
    }
  }
}

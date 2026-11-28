import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { getFirebaseApp } from '../firebase';
import { isStandalone } from '../lib/platform';

export const auth = () => getAuth(getFirebaseApp());

export function watchUser(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth(), cb);
}

/** After a redirect sign-in (installed app), report any error that came back. */
export async function redirectError(): Promise<string | null> {
  try {
    await getRedirectResult(auth());
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  // Installed apps (especially on iPhone) handle redirects better than popups.
  if (isStandalone()) return signInWithRedirect(auth(), provider);
  try {
    await signInWithPopup(auth(), provider);
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth(), provider);
    } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
      throw e;
    }
  }
}

export const signOut = () => fbSignOut(auth());

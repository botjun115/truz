import { FirebaseError } from "firebase/app";
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  linkWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  type Auth,
} from "firebase/auth";

function isFirebaseCode(error: unknown, code: string): boolean {
  return error instanceof FirebaseError && error.code === code;
}

export function emailAuthErrorMessage(
  error: unknown,
  fallback = "ログインできませんでした。",
): string {
  if (isFirebaseCode(error, "auth/invalid-email")) {
    return "メールアドレスの形式を確認してください。";
  }
  if (isFirebaseCode(error, "auth/missing-password") || isFirebaseCode(error, "auth/weak-password")) {
    return "パスワードは6文字以上にしてください。";
  }
  if (
    isFirebaseCode(error, "auth/invalid-credential") ||
    isFirebaseCode(error, "auth/wrong-password") ||
    isFirebaseCode(error, "auth/user-not-found")
  ) {
    return "メールアドレスかパスワードが違います。";
  }
  if (isFirebaseCode(error, "auth/email-already-in-use")) {
    return "このメールアドレスはすでに使われています。ログインしてください。";
  }
  if (isFirebaseCode(error, "auth/too-many-requests")) {
    return "試行が多すぎます。しばらくしてからもう一度お試しください。";
  }
  if (isFirebaseCode(error, "auth/network-request-failed")) {
    return "通信を確認して、もう一度お試しください。";
  }
  if (isFirebaseCode(error, "auth/operation-not-allowed")) {
    return "メールログインが無効です。FirebaseコンソールのAuthenticationでメール／パスワードを有効にしてください。";
  }
  if (error instanceof Error && error.message && !(error instanceof FirebaseError)) {
    return error.message;
  }
  return fallback;
}

function requireEmailPassword(email: string, password: string): { email: string; password: string } {
  const normalizedEmail = email.trim();
  if (!normalizedEmail || !normalizedEmail.includes("@")) {
    throw new FirebaseError("auth/invalid-email", "invalid email");
  }
  if (password.length < 6) {
    throw new FirebaseError("auth/weak-password", "weak password");
  }
  return { email: normalizedEmail, password };
}

export async function signInWithEmail(auth: Auth, email: string, password: string): Promise<void> {
  const input = requireEmailPassword(email, password);
  const current = auth.currentUser;
  if (current?.isAnonymous) {
    try {
      await linkWithCredential(current, EmailAuthProvider.credential(input.email, input.password));
      return;
    } catch (error) {
      if (
        !isFirebaseCode(error, "auth/email-already-in-use") &&
        !isFirebaseCode(error, "auth/credential-already-in-use") &&
        !isFirebaseCode(error, "auth/provider-already-linked")
      ) {
        throw error;
      }
    }
  }
  await signInWithEmailAndPassword(auth, input.email, input.password);
}

export async function signUpWithEmail(auth: Auth, email: string, password: string): Promise<void> {
  const input = requireEmailPassword(email, password);
  const current = auth.currentUser;
  if (current?.isAnonymous) {
    await linkWithCredential(current, EmailAuthProvider.credential(input.email, input.password));
    return;
  }
  await createUserWithEmailAndPassword(auth, input.email, input.password);
}

export async function resetEmailPassword(auth: Auth, email: string): Promise<void> {
  const normalizedEmail = email.trim();
  if (!normalizedEmail || !normalizedEmail.includes("@")) {
    throw new FirebaseError("auth/invalid-email", "invalid email");
  }
  await sendPasswordResetEmail(auth, normalizedEmail);
}

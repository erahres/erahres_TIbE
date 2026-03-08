import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  FirebaseError,
  type User as FirebaseUser,
} from "firebase/auth";
import { useMutation, UseMutationResult } from "@tanstack/react-query";
import { auth } from "@/lib/firebase";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { User } from "@shared/schema";

// ─── Types ────────────────────────────────────────────────────────────────────

type LoginData = { email: string; password: string };
type RegisterData = { email: string; password: string; username: string; name?: string };

type AuthContextType = {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  isLoading: boolean;
  loginMutation: UseMutationResult<void, Error, LoginData>;
  logoutMutation: UseMutationResult<void, Error, void>;
  registerMutation: UseMutationResult<void, Error, RegisterData>;
};

// ─── Context ──────────────────────────────────────────────────────────────────

export const AuthContext = createContext<AuthContextType | null>(null);

function firebaseErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/invalid-email":
        return "Ogiltig e-postadress";
      case "auth/user-disabled":
        return "Kontot är inaktiverat";
      case "auth/user-not-found":
      case "auth/wrong-password":
      case "auth/invalid-credential":
        return "Fel e-postadress eller lösenord";
      case "auth/email-already-in-use":
        return "E-postadressen används redan";
      case "auth/weak-password":
        return "Lösenordet är för svagt (minst 6 tecken)";
      case "auth/too-many-requests":
        return "För många försök. Försök igen senare.";
      default:
        return error.message;
    }
  }
  return error instanceof Error ? error.message : "Ett okänt fel uppstod";
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firestoreUser, setFirestoreUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Listen to Firebase Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        try {
          const token = await fbUser.getIdToken();
          const res = await fetch("/api/user", {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const profile = await res.json();
            setFirestoreUser(profile);
          } else {
            setFirestoreUser(null);
          }
        } catch {
          setFirestoreUser(null);
        }
      } else {
        setFirestoreUser(null);
      }
      setIsLoading(false);
    });
    return unsubscribe;
  }, []);

  const loginMutation = useMutation({
    mutationFn: async ({ email, password }: LoginData) => {
      await signInWithEmailAndPassword(auth, email, password);
      // Profile is loaded by onAuthStateChanged listener above
    },
    onSuccess: () => {
      toast({ title: "Inloggad", description: "Du har loggats in framgångsrikt" });
    },
    onError: (error: Error) => {
      toast({
        title: "Inloggning misslyckades",
        description: firebaseErrorMessage(error),
        variant: "destructive",
      });
    },
  });

  const registerMutation = useMutation({
    mutationFn: async ({ email, password, username, name }: RegisterData) => {
      // 1. Create Firebase Auth account
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      // 2. Create Firestore user profile
      const token = await credential.user.getIdToken();
      const res = await fetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username, name }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || "Kunde inte skapa användarprofil");
      }
      const profile = await res.json();
      setFirestoreUser(profile);
    },
    onSuccess: () => {
      toast({ title: "Konto skapat", description: "Ditt konto har skapats och du är nu inloggad" });
    },
    onError: (error: Error) => {
      toast({
        title: "Registrering misslyckades",
        description: firebaseErrorMessage(error),
        variant: "destructive",
      });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await signOut(auth);
      setFirestoreUser(null);
      queryClient.clear();
    },
    onSuccess: () => {
      toast({ title: "Utloggad", description: "Du har loggats ut framgångsrikt" });
    },
    onError: (error: Error) => {
      toast({
        title: "Utloggning misslyckades",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  return (
    <AuthContext.Provider
      value={{
        user: firestoreUser,
        firebaseUser,
        isLoading,
        loginMutation,
        logoutMutation,
        registerMutation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

"use client";

import * as React from "react";
import { MotionConfig } from "motion/react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  auth,
  googleProvider,
  testFirestoreConnection,
} from "@/lib/firebase";
import {
  checkIsAdmin,
  ensureUserProfile,
  updateUserProfileFields,
  type UserProfile,
} from "@/lib/firestore";
import { en } from "@/lib/i18n/en";
import { bn } from "@/lib/i18n/bn";
import type {
  LanguageCode,
  ThemeMode,
  TranslationDictionary,
} from "@/lib/i18n/types";
import { ToastProvider } from "@/components/ui/Toast";
import { ErrorBoundary } from "./ErrorBoundary";

const THEME_STORAGE_KEY = "motion-studio-theme";
const LANG_STORAGE_KEY = "motion-studio-lang";

export interface ActiveLongTaskState {
  title: string;
  stageLabel: string;
  percent?: number;
  href: string;
}

interface AppContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  isOffline: boolean;
  theme: ThemeMode;
  language: LanguageCode;
  t: TranslationDictionary;
  activeLongTask: ActiveLongTaskState | null;
  setActiveLongTask: (task: ActiveLongTaskState | null) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  setTheme: (mode: ThemeMode) => Promise<void>;
  setLanguage: (lang: LanguageCode) => Promise<void>;
  updateProfile: (
    updates: Partial<
      Pick<
        UserProfile,
        | "displayName"
        | "preferredLanguage"
        | "preferredTheme"
        | "onboardingCompleted"
      >
    >
  ) => Promise<void>;
}

const AppContext = React.createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = React.useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProviders");
  }
  return ctx;
}

function applyThemeToDom(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  if (mode === "light") {
    root.classList.add("light");
  } else if (mode === "dark") {
    root.classList.add("dark");
  } else {
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)"
    ).matches;
    root.classList.add(prefersDark ? "dark" : "light");
  }
}

function applyLangToDom(lang: LanguageCode) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lang;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [authReady, setAuthReady] = React.useState(false);
  const [isOffline, setIsOffline] = React.useState(false);

  const [theme, setThemeState] = React.useState<ThemeMode>("system");
  const [language, setLanguageState] = React.useState<LanguageCode>("en");
  const [activeLongTask, setActiveLongTask] =
    React.useState<ActiveLongTaskState | null>(null);

  // Initialize local theme, language, offline listeners, and Firestore check
  React.useEffect(() => {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
    const initialTheme: ThemeMode =
      savedTheme === "light" || savedTheme === "dark" || savedTheme === "system"
        ? savedTheme
        : "system";
    applyThemeToDom(initialTheme);

    const savedLang = localStorage.getItem(LANG_STORAGE_KEY) as LanguageCode | null;
    const initialLang: LanguageCode =
      savedLang === "bn" || savedLang === "en" ? savedLang : "en";
    applyLangToDom(initialLang);

    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setThemeState(initialTheme);
      setLanguageState(initialLang);
      setIsOffline(!navigator.onLine);
    });

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemThemeChange = () => {
      const current = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
      if (!current || current === "system") {
        applyThemeToDom("system");
      }
    };
    mql.addEventListener("change", onSystemThemeChange);

    testFirestoreConnection();

    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      mql.removeEventListener("change", onSystemThemeChange);
    };
  }, []);

  // Auth listener
  React.useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      setUser(firebaseUser);
      try {
        const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
        const savedLang = localStorage.getItem(LANG_STORAGE_KEY) as LanguageCode | null;

        const [userProfile, adminFlag] = await Promise.all([
          ensureUserProfile(firebaseUser, {
            language: savedLang === "bn" ? "bn" : "en",
            theme:
              savedTheme === "light" ||
              savedTheme === "dark" ||
              savedTheme === "system"
                ? savedTheme
                : "system",
          }),
          checkIsAdmin(firebaseUser.uid),
        ]);

        setProfile(userProfile);
        setIsAdmin(adminFlag);

        if (userProfile.preferredTheme) {
          setThemeState(userProfile.preferredTheme);
          localStorage.setItem(THEME_STORAGE_KEY, userProfile.preferredTheme);
          applyThemeToDom(userProfile.preferredTheme);
        }
        if (userProfile.preferredLanguage) {
          setLanguageState(userProfile.preferredLanguage);
          localStorage.setItem(LANG_STORAGE_KEY, userProfile.preferredLanguage);
          applyLangToDom(userProfile.preferredLanguage);
        }
      } catch (err) {
        console.error("Failed to load user profile:", err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = React.useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOutUser = React.useCallback(async () => {
    await signOut(auth);
  }, []);

  const setTheme = React.useCallback(
    async (mode: ThemeMode) => {
      setThemeState(mode);
      localStorage.setItem(THEME_STORAGE_KEY, mode);
      applyThemeToDom(mode);
      if (user) {
        setProfile((prev) =>
          prev ? { ...prev, preferredTheme: mode } : prev
        );
        await updateUserProfileFields(user.uid, { preferredTheme: mode });
      }
    },
    [user]
  );

  const setLanguage = React.useCallback(
    async (lang: LanguageCode) => {
      setLanguageState(lang);
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      applyLangToDom(lang);
      if (user) {
        setProfile((prev) =>
          prev ? { ...prev, preferredLanguage: lang } : prev
        );
        await updateUserProfileFields(user.uid, { preferredLanguage: lang });
      }
    },
    [user]
  );

  const updateProfile = React.useCallback(
    async (
      updates: Partial<
        Pick<
          UserProfile,
          | "displayName"
          | "preferredLanguage"
          | "preferredTheme"
          | "onboardingCompleted"
        >
      >
    ) => {
      if (!user) return;
      await updateUserProfileFields(user.uid, updates);
      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    },
    [user]
  );

  const t = language === "bn" ? bn : en;

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <AppContext.Provider
            value={{
              user,
              profile,
              isAdmin,
              authReady,
              isOffline,
              theme,
              language,
              t,
              activeLongTask,
              setActiveLongTask,
              signInWithGoogle,
              signOutUser,
              setTheme,
              setLanguage,
              updateProfile,
            }}
          >
            {children}
          </AppContext.Provider>
        </ToastProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

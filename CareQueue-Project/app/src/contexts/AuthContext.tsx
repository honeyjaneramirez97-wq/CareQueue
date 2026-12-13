import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Profile } from '../types/database'
import {
  AuthContext,
  type AuthContextValue,
  type SignInResult,
  type SignUpInput,
  type SignUpResult,
} from './auth-context'

async function fetchUserProfile(userId: string): Promise<{
  profile: Profile | null
  error: string | null
}> {
  if (!supabase) {
    return { profile: null, error: 'Supabase client is not configured.' }
  }

  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, full_name, username, email, role, status, created_at, updated_at',
    )
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    return {
      profile: null,
      error: 'Unable to load your account profile. Please try again.',
    }
  }

  if (!data) {
    return {
      profile: null,
      error:
        'Your user profile could not be found. Please contact the clinic administrator.',
    }
  }

  return { profile: data as Profile, error: null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [authInitialized, setAuthInitialized] = useState(!isSupabaseConfigured)
  const [authError, setAuthError] = useState<string | null>(null)

  // Monotonic counter to discard stale async profile responses on rapid auth changes
  const profileRequestRef = useRef(0)

  // 1. Restore session on mount and subscribe to auth state changes.
  //    Never await Supabase DB queries inside onAuthStateChange to avoid auth-lock deadlocks.
  useEffect(() => {
    if (!supabase) {
      return
    }

    let isMounted = true

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return
        if (error) {
          setSession(null)
          setUser(null)
          setProfile(null)
        } else {
          setSession(data.session)
          setUser(data.session?.user ?? null)
        }
        setAuthInitialized(true)
      })
      .catch(() => {
        if (!isMounted) return
        setSession(null)
        setUser(null)
        setProfile(null)
        setAuthInitialized(true)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return

      setSession(nextSession)
      setUser(nextSession?.user ?? null)

      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        setProfile(null)
      }

      setAuthInitialized(true)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  // Derived active profile for the current user (prevents stale profile flash or cascading effect state)
  const activeProfile =
    user && profile && profile.id === user.id ? profile : null

  // 2. Load and validate public.profiles whenever an authenticated user lacks a loaded profile.
  useEffect(() => {
    if (!authInitialized || !supabase || !user || activeProfile) {
      return
    }

    const client = supabase
    const requestId = ++profileRequestRef.current

    void (async () => {
      const { profile: loadedProfile, error } = await fetchUserProfile(user.id)

      if (requestId !== profileRequestRef.current) {
        return
      }

      if (error || !loadedProfile) {
        setProfile(null)
        setSession(null)
        setUser(null)
        setAuthError(
          error ??
            'Your account profile is unavailable. Please contact the clinic administrator.',
        )
        await client.auth.signOut()
        return
      }

      if (loadedProfile.status !== 'active') {
        setProfile(null)
        setSession(null)
        setUser(null)
        setAuthError(
          'Your account is currently inactive. Please contact the clinic administrator.',
        )
        await client.auth.signOut()
        return
      }

      setProfile(loadedProfile)
      setAuthError(null)
    })()
  }, [authInitialized, user, activeProfile])

  const clearAuthError = useCallback(() => {
    setAuthError(null)
  }, [])

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      if (!supabase) {
        return {
          error:
            'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local.',
        }
      }

      setAuthError(null)
      const requestId = ++profileRequestRef.current

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      })

      if (error) {
        return {
          error:
            error.message === 'Invalid login credentials'
              ? 'Invalid email address or password.'
              : error.message,
        }
      }

      if (!data.user || !data.session) {
        return { error: 'Unable to establish an authenticated session.' }
      }

      const { profile: loadedProfile, error: profileError } =
        await fetchUserProfile(data.user.id)

      // Invalidate any concurrent effect fetch triggered by onAuthStateChange
      profileRequestRef.current =
        Math.max(profileRequestRef.current, requestId) + 1

      if (profileError || !loadedProfile) {
        setProfile(null)
        setSession(null)
        setUser(null)
        await supabase.auth.signOut()
        const msg =
          profileError ??
          'Your account profile could not be loaded. Please contact the clinic administrator.'
        setAuthError(msg)
        return { error: msg }
      }

      if (loadedProfile.status !== 'active') {
        setProfile(null)
        setSession(null)
        setUser(null)
        await supabase.auth.signOut()
        const msg =
          'Your account is currently inactive. Please contact the clinic administrator.'
        setAuthError(msg)
        return { error: msg }
      }

      setSession(data.session)
      setUser(data.user)
      setProfile(loadedProfile)

      return { profile: loadedProfile }
    },
    [],
  )

  const signUp = useCallback(
    async ({
      fullName,
      username,
      email,
      password,
    }: SignUpInput): Promise<SignUpResult> => {
      if (!supabase) {
        return {
          error:
            'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local.',
        }
      }

      setAuthError(null)

      // Public signup passes only full_name and username; the database trigger
      // always enforces role='patient' and status='active'.
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            username: username.trim().toLowerCase(),
          },
        },
      })

      if (error) {
        return { error: error.message }
      }

      // Supabase returns an empty identities array when the email is already registered
      // and email confirmation is enabled.
      if (
        data.user &&
        data.user.identities &&
        data.user.identities.length === 0
      ) {
        return {
          error:
            'An account with this email address may already exist. Please try signing in instead.',
        }
      }

      // Email confirmation is enabled: no active session until email is verified
      if (!data.session || !data.user) {
        return {
          requiresEmailConfirmation: true,
          message:
            'Patient account created! Please check your email inbox and confirm your email address before signing in.',
        }
      }

      // Email confirmation is disabled: load the newly created profile
      profileRequestRef.current++
      const { profile: loadedProfile, error: profileError } =
        await fetchUserProfile(data.user.id)

      if (profileError || !loadedProfile) {
        return {
          requiresEmailConfirmation: true,
          message:
            'Patient account created! Please sign in with your new email and password.',
        }
      }

      setSession(data.session)
      setUser(data.user)
      setProfile(loadedProfile)

      return {
        requiresEmailConfirmation: false,
        profile: loadedProfile,
        message: 'Patient account created successfully!',
      }
    },
    [],
  )

  const signOut = useCallback(async () => {
    profileRequestRef.current++
    if (supabase) {
      await supabase.auth.signOut()
    }
    setSession(null)
    setUser(null)
    setProfile(null)
    setAuthError(null)
  }, [])

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!supabase || !user) {
      return null
    }

    const { profile: loadedProfile, error } = await fetchUserProfile(user.id)
    if (error || !loadedProfile) {
      return null
    }

    if (loadedProfile.status !== 'active') {
      setProfile(null)
      setSession(null)
      setUser(null)
      setAuthError(
        'Your account is currently inactive. Please contact the clinic administrator.',
      )
      await supabase.auth.signOut()
      return null
    }

    setProfile(loadedProfile)
    return loadedProfile
  }, [user])

  const loading = !authInitialized || (Boolean(user) && !activeProfile)

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile: activeProfile,
      accountStatus: activeProfile?.status ?? null,
      loading,
      authError,
      isConfigured: isSupabaseConfigured,
      clearAuthError,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    }),
    [
      session,
      user,
      activeProfile,
      loading,
      authError,
      clearAuthError,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

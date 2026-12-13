import { createContext, useContext } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import type { AccountStatus, Profile } from '../types/database'

export interface SignInResult {
  profile?: Profile
  error?: string
}

export interface SignUpInput {
  fullName: string
  username: string
  email: string
  password: string
}

export interface SignUpResult {
  requiresEmailConfirmation?: boolean
  profile?: Profile
  message?: string
  error?: string
}

export interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  accountStatus: AccountStatus | null
  loading: boolean
  authError: string | null
  isConfigured: boolean
  clearAuthError: () => void
  signIn: (email: string, password: string) => Promise<SignInResult>
  signUp: (input: SignUpInput) => Promise<SignUpResult>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<Profile | null>
}

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.')
  }
  return ctx
}

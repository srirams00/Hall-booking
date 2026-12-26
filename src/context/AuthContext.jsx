import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase, isSupabaseConfigured, LOGIN_EMAIL_DOMAIN } from '../lib/supabase'
import { clearCache } from '../lib/cache'
import { resolveLoginEmail } from '../utils/bookingUtils'

const PROFILE_CACHE_KEY = 'sjc_profile_cache'

function readCachedProfile() {
  try {
    const raw = sessionStorage.getItem(PROFILE_CACHE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeCachedProfile(profile) {
  try {
    if (profile) sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile))
    else sessionStorage.removeItem(PROFILE_CACHE_KEY)
  } catch {
    // Ignore storage quota errors
  }
}

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(() => (isSupabaseConfigured ? readCachedProfile() : null))
  const [loading, setLoading] = useState(() => isSupabaseConfigured && !readCachedProfile())
  const profileReqRef = useRef({ userId: null, promise: null })

  const loadProfile = useCallback(async (userId) => {
    if (!supabase || !userId) {
      profileReqRef.current = { userId: null, promise: null }
      setProfile(null)
      return null
    }
    if (profileReqRef.current.userId === userId && profileReqRef.current.promise) {
      return profileReqRef.current.promise
    }
    const promise = (async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, role, display_name, department_id, email, phone, department:departments(id, code, name)')
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Failed to load profile:', error.message)
        profileReqRef.current = { userId: null, promise: null }
        setProfile(null)
        writeCachedProfile(null)
        return null
      }
      setProfile(data)
      writeCachedProfile(data)
      return data
    })()
    profileReqRef.current = { userId, promise }
    return promise
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return

    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session?.user) {
        await loadProfile(data.session.user.id)
      }
      setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      if (nextSession?.user) {
        await loadProfile(nextSession.user.id)
      } else {
        profileReqRef.current = { userId: null, promise: null }
        setProfile(null)
      }
      setLoading(false)
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signIn = async (loginId, password) => {
    if (!isSupabaseConfigured || !supabase) {
      return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.' }
    }
    const email = resolveLoginEmail(loginId, LOGIN_EMAIL_DOMAIN)
    if (!email || !password) {
      return { error: 'Enter your ID/email and password.' }
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error: error.message }

    const userProfile = await loadProfile(data.user.id)
    if (!userProfile) {
      await supabase.auth.signOut()
      return { error: 'No role profile found for this account. Ask the Manager to link your profile.' }
    }
    return { profile: userProfile }
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    profileReqRef.current = { userId: null, promise: null }
    setSession(null)
    setProfile(null)
    writeCachedProfile(null)
    clearCache()
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, signIn, signOut, isSupabaseConfigured }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

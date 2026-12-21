import { useEffect, useMemo, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../services/supabase.js'

import { AuthContext } from './auth-context.js'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [sessionLoading, setSessionLoading] = useState(isSupabaseConfigured)
  const [profileState, setProfileState] = useState(null)

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (!error) setSession(data.session)
      setSessionLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setSessionLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session?.user?.id || !supabase || profileState?.userId === session.user.id) return undefined

    let active = true
    supabase.from('profiles').select('id,email,full_name,role,is_active').eq('id', session.user.id).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        setProfileState({ userId: session.user.id, profile: data, error: error?.message ?? '' })
      })
      .catch((error) => { if (active) setProfileState({ userId: session.user.id, profile: null, error: error.message }) })

    return () => { active = false }
  }, [session?.user?.id, profileState?.userId])

  const profileReady = Boolean(session?.user?.id && profileState?.userId === session.user.id)
  const profile = profileReady ? profileState.profile : null
  const profileError = profileReady ? profileState.error : ''
  const profileLoading = Boolean(session?.user?.id && !profileReady)

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    profile,
    profileError,
    loading: sessionLoading || profileLoading,
    configured: isSupabaseConfigured,
    async signIn(email, password) {
      if (!supabase) throw new Error('Add your Supabase URL and anon key to .env.local first.')
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
    },
    async signOut() {
      if (!supabase) return
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    },
  }), [session, profile, profileError, sessionLoading, profileLoading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
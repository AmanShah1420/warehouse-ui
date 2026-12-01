import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, login as apiLogin, setUnauthorizedHandler, tokenStore } from './api'
import type { Role, User } from './types'

interface AuthState {
  user: User | null
  loading: boolean
  login: (u: string, p: string) => Promise<void>
  logout: () => Promise<void>
  can: { operate: boolean; dashboard: boolean; admin: boolean }
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(!!tokenStore.get())
  const [sessionVersion, setSessionVersion] = useState(0)
  const currentRole = useRef<Role | null>(null)
  const qc = useQueryClient()

  const clear = useCallback(() => {
    tokenStore.clear()
    setUser(null)
    currentRole.current = null
    setLoading(false)
    setSessionVersion((v) => v + 1)
    qc.clear()
  }, [qc])

  useEffect(() => {
    setUnauthorizedHandler(clear)
    return () => setUnauthorizedHandler(null)
  }, [clear])

  useEffect(() => {
    const token = tokenStore.get()
    if (!token) return
    const controller = new AbortController()
    let fetching = false
    let active = true
    const refresh = async () => {
      if (fetching || document.hidden) return
      fetching = true
      try {
        const next = await api<User>('/auth/me/', { signal: controller.signal })
        if (!active || token !== tokenStore.get()) return
        if (currentRole.current && currentRole.current !== next.role) qc.clear()
        currentRole.current = next.role
        setUser(next)
      } catch {
        // 401 clears the session through the API handler. Transient failures
        // retain the last known role; the backend still checks every request.
      } finally {
        fetching = false
        if (active && token === tokenStore.get()) setLoading(false)
      }
    }
    void refresh()
    const interval = window.setInterval(() => void refresh(), 3000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      controller.abort()
      window.clearInterval(interval)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [qc, sessionVersion])

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== 'wh_token' && event.key !== null) return
      currentRole.current = null
      setUser(null)
      setLoading(!!tokenStore.get())
      qc.clear()
      setSessionVersion((v) => v + 1)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [qc])

  const value = useMemo<AuthState>(() => {
    const role: Role | undefined = user?.role
    return {
      user,
      loading,
      login: async (u, p) => {
        const r = await apiLogin(u, p)
        tokenStore.set(r.token)
        qc.clear()
        currentRole.current = r.user.role
        setUser(r.user)
        setSessionVersion((v) => v + 1)
      },
      logout: async () => {
        try {
          await api('/auth/logout/', { method: 'POST' })
        } catch {
          /* token may already be invalid */
        }
        clear()
      },
      can: {
        operate: role === 'admin' || role === 'technician',
        dashboard: role === 'admin' || role === 'auditor',
        admin: role === 'admin',
      },
    }
  }, [user, loading, qc, clear])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}

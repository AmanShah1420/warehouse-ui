import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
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
  const qc = useQueryClient()

  const clear = useCallback(() => {
    tokenStore.clear()
    setUser(null)
    qc.clear()
  }, [qc])

  useEffect(() => {
    setUnauthorizedHandler(clear)
    return () => setUnauthorizedHandler(null)
  }, [clear])

  useEffect(() => {
    if (!tokenStore.get()) return
    api<User>('/auth/me/')
      .then(setUser)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const value = useMemo<AuthState>(() => {
    const role: Role | undefined = user?.role
    return {
      user,
      loading,
      login: async (u, p) => {
        const r = await apiLogin(u, p)
        tokenStore.set(r.token)
        qc.clear()
        setUser(r.user)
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

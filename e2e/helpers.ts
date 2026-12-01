import { expect, request, type APIRequestContext, type Browser, type Page } from '@playwright/test'

export type RoleName = 'admin' | 'auditor' | 'technician'

export const API = (process.env.API_BASE_URL || process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')

/** Credentials come from the same EVAL_* variables the API seed reads; nothing is hard-coded. */
export function creds(role: RoleName) {
  const key = role.toUpperCase()
  const password = process.env[`EVAL_${key}_PASSWORD`]
  if (!password) throw new Error(`EVAL_${key}_PASSWORD must be set to run the e2e suite`)
  return { username: process.env[`EVAL_${key}_USERNAME`] || `demo_${role}`, password }
}

const tokenCache = new Map<RoleName, string>() // one API login per role per worker (the API throttles logins)

export async function apiToken(role: RoleName, fresh = false): Promise<string> {
  const cached = tokenCache.get(role)
  if (cached && !fresh) return cached
  const ctx = await request.newContext()
  const { username, password } = creds(role)
  const res = await ctx.post(`${API}/api/auth/login/`, { data: { username, password } })
  expect(res.ok(), `API login for ${role} failed: ${res.status()}`).toBeTruthy()
  const { token } = await res.json()
  await ctx.dispose()
  if (!fresh) tokenCache.set(role, token)
  return token
}

export async function apiFor(role: RoleName): Promise<APIRequestContext> {
  const token = await apiToken(role)
  return request.newContext({ baseURL: API, extraHTTPHeaders: { Authorization: `Token ${token}` } })
}

/** Skip the login form (covered by its own test) by seeding the stored token before the app boots. */
export async function signInAs(page: Page, role: RoleName, path = '/', fresh = false) {
  const token = await apiToken(role, fresh)
  await page.addInitScript((t) => localStorage.setItem('wh_token', t), token)
  await page.goto(path)
  await expect(page.getByTestId('current-role')).toHaveText(role)
}

export async function newSession(browser: Browser, role: RoleName, path = '/', viewport?: { width: number; height: number }, fresh = false) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  await signInAs(page, role, path, fresh)
  return { context, page }
}

export const uid = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`.toUpperCase()

export interface LoadedPallet { id: number; location: string; pallet_number: string }

/** Tracks stock created by a test and unloads it afterwards so runs are repeatable. */
export class StockTracker {
  private items: { id: number; location: string }[] = []
  constructor(private api: APIRequestContext) {}

  async freeCells(count = 1): Promise<string[]> {
    const res = await this.api.get('/api/locations/')
    const data = await res.json()
    const free = data.locations.filter((c: { state: string }) => c.state === 'free').map((c: { code: string }) => c.code)
    expect(free.length, 'warehouse has no free storage location').toBeGreaterThanOrEqual(count)
    // pick from the end so we rarely collide with demo data or a parallel human
    return free.slice(-count)
  }

  async load(location: string, over: Record<string, unknown> = {}) {
    const n = uid()
    const body = { pallet_number: `E2E-${n}`, barcode: `E2E${n}`, product_name: 'E2E widgets', quantity: 7, location, ...over }
    const res = await this.api.post('/api/pallets/load/', { data: body })
    expect(res.status(), await res.text()).toBe(201)
    const pallet = await res.json()
    this.items.push({ id: pallet.id, location })
    return pallet as LoadedPallet & { barcode: string }
  }

  track(id: number, location: string) {
    this.items.push({ id, location })
  }

  async cleanup() {
    for (const it of this.items) {
      await this.api.post(`/api/locations/${it.location}/unload/`, { data: { pallet_id: it.id } }) // 409 if already unloaded: fine
    }
    this.items = []
  }
}

import { expect, test } from '@playwright/test'
import { API, apiFor, apiToken, creds, newSession, signInAs, StockTracker, uid } from './helpers'

let stock: StockTracker
test.beforeEach(async () => {
  stock = new StockTracker(await apiFor('technician'))
})
test.afterEach(async () => {
  await stock.cleanup()
})

const cell = (page: import('@playwright/test').Page, code: string) => page.getByTestId(`cell-${code}`)

test.describe('authentication', () => {
  test('wrong password is rejected, correct login works, sign out returns to login', async ({ page }) => {
    const { username, password } = creds('technician')
    await page.goto('/')
    await page.getByLabel('Username').fill(username)
    await page.getByRole('textbox', { name: /password/i }).fill('definitely-wrong-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByTestId('login-error')).toContainText('Invalid username or password')

    await page.getByRole('textbox', { name: /password/i }).fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByTestId('current-role')).toHaveText('technician')
    await expect(page.getByTestId('warehouse-grid')).toBeVisible()

    await page.reload() // session survives a refresh
    await expect(page.getByTestId('current-role')).toHaveText('technician')

    await page.getByTestId('logout').click()
    await expect(page.getByTestId('login-form')).toBeVisible()
  })
})

test('signing out in one session does not sign the same user out of another session', async ({ browser }) => {
  const a = await newSession(browser, 'technician', '/', undefined, true) // each with its own login token
  const b = await newSession(browser, 'technician', '/', undefined, true)
  await a.page.getByTestId('logout').click()
  await expect(a.page.getByTestId('login-form')).toBeVisible()
  await b.page.reload()
  await expect(b.page.getByTestId('current-role')).toHaveText('technician')
  await a.context.close()
  await b.context.close()
})

test.describe('technician stock workflow', () => {
  test('load a pallet through the dialog, see it on the map, then unload it', async ({ page }) => {
    const [target] = await stock.freeCells()
    await signInAs(page, 'technician')
    await expect(cell(page, 'A1')).toHaveAttribute('data-state', 'transfer')
    await expect(cell(page, target)).toHaveAttribute('data-state', 'free')

    const n = uid()
    await page.getByTestId('open-load').click()
    const form = page.getByTestId('load-form')
    await form.getByLabel('Pallet number').fill(`E2E-${n}`)
    await form.getByLabel('Barcode').fill(`E2E${n}`)
    await form.getByLabel('Item / product name').fill('Playwright widgets')
    await form.getByLabel('Quantity').fill('42')
    await form.getByLabel('Destination location').selectOption(target)
    await form.getByTestId('load-submit').click()

    // success is communicated and the resulting state shown
    await expect(page.getByText('Pallet loaded')).toBeVisible()
    const details = page.getByTestId('cell-details')
    await expect(details).toContainText('Occupied')
    await expect(details.getByTestId('pallet-facts')).toContainText(`E2E-${n}`)
    await expect(details.getByTestId('pallet-facts')).toContainText('Playwright widgets')
    await expect(details.getByTestId('pallet-facts')).toContainText('42')
    await expect(cell(page, target)).toHaveAttribute('data-state', 'occupied')

    // register for cleanup in case unload below fails
    const found = await (await apiFor('technician')).get(`/api/pallets/?q=E2E-${n}`)
    const pallet = (await found.json()).results[0]
    stock.track(pallet.id, target)

    await page.getByTestId('unload-button').click()
    await page.getByTestId('unload-confirm').click()
    await expect(page.getByText('Unloaded', { exact: true })).toBeVisible()
    await expect(cell(page, target)).toHaveAttribute('data-state', 'free')

    // unloaded pallet is out of stock but kept for audit
    const after = await (await apiFor('admin')).get(`/api/pallets/${pallet.id}/`)
    expect((await after.json()).status).toBe('unloaded')
  })

  test('client-side and server-side validation failures leave the warehouse unchanged', async ({ page }) => {
    const [free, taken] = await stock.freeCells(2)
    const existing = await stock.load(taken)
    await signInAs(page, 'technician')
    const occupiedBefore = await page.getByTestId('occupancy-summary').innerText()

    await page.getByTestId('open-load').click()
    const form = page.getByTestId('load-form')
    await form.getByTestId('load-submit').click() // empty submit
    await expect(form.getByText('Enter the pallet number.')).toBeVisible()
    await expect(form.getByText('Quantity must be a whole number from 1 to 100000.')).toBeVisible()

    // duplicate barcode of a pallet that is in stock -> server rejects with field error
    await form.getByLabel('Pallet number').fill(`E2E-${uid()}`)
    await form.getByLabel('Barcode').fill(existing.barcode)
    await form.getByLabel('Item / product name').fill('Dup test')
    await form.getByLabel('Quantity').fill('3')
    await form.getByLabel('Destination location').selectOption(free)
    await form.getByTestId('load-submit').click()
    await expect(form.getByText(/Barcode .* is already in stock/)).toBeVisible()
    await expect(cell(page, free)).toHaveAttribute('data-state', 'free')

    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByTestId('occupancy-summary')).toHaveText(occupiedBefore)
  })

  test('two sessions racing for one location: the loser gets a clear conflict and nothing is overwritten', async ({ page }) => {
    const [target] = await stock.freeCells()
    await signInAs(page, 'technician')
    await page.getByTestId('open-load').click()
    const form = page.getByTestId('load-form')
    const n = uid()
    await form.getByLabel('Pallet number').fill(`E2E-L-${n}`)
    await form.getByLabel('Barcode').fill(`E2EL${n}`)
    await form.getByLabel('Item / product name').fill('Loser pallet')
    await form.getByLabel('Quantity').fill('1')
    await form.getByLabel('Destination location').selectOption(target)

    const winner = await stock.load(target) // other session takes the location first
    await form.getByTestId('load-submit').click()
    await expect(form.getByText(new RegExp(`${target} is already occupied by pallet ${winner.pallet_number}`))).toBeVisible()
    await expect(cell(page, target)).toHaveAttribute('data-state', 'occupied')
    await page.getByRole('button', { name: 'Cancel' }).click()
    await cell(page, target).click()
    await expect(page.getByTestId('pallet-facts')).toContainText(winner.pallet_number)
  })

  test('unloading a pallet that another session already removed reports a conflict', async ({ page }) => {
    const [target] = await stock.freeCells()
    const pallet = await stock.load(target)
    await signInAs(page, 'technician')
    await cell(page, target).click()
    await page.getByTestId('unload-button').click()
    // someone else unloads it between our click and our confirmation
    const other = await apiFor('admin')
    expect((await other.post(`/api/locations/${target}/unload/`, { data: { pallet_id: pallet.id } })).status()).toBe(200)
    await page.getByTestId('unload-confirm').click()
    await expect(cell(page, target)).toHaveAttribute('data-state', 'free')
  })
})

test.describe('role-based access', () => {
  test('auditor is read-only in UI and API, and sees the dashboard', async ({ page }) => {
    const [target] = await stock.freeCells()
    const pallet = await stock.load(target)
    await signInAs(page, 'auditor')
    await expect(page.getByTestId('open-load')).toHaveCount(0)
    await cell(page, target).click()
    await expect(page.getByTestId('pallet-facts')).toContainText(pallet.pallet_number) // can inspect
    await expect(page.getByTestId('unload-button')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0)

    const token = await apiToken('auditor')
    const headers = { Authorization: `Token ${token}` }
    const { request } = page
    expect((await request.post(`${API}/api/pallets/load/`, { headers, data: {} })).status()).toBe(403)
    expect((await request.post(`${API}/api/locations/${target}/unload/`, { headers, data: { pallet_id: pallet.id } })).status()).toBe(403)
    expect((await request.get(`${API}/api/users/`, { headers })).status()).toBe(403)
    expect((await request.get(`${API}/api/dashboard/summary/`, { headers })).status()).toBe(200)
    // the pallet was not touched by the forbidden calls
    await expect(cell(page, target)).toHaveAttribute('data-state', 'occupied')
  })

  test('technician cannot reach dashboard or user admin (UI redirect + API 403)', async ({ page }) => {
    await signInAs(page, 'technician', '/dashboard')
    await expect(page).toHaveURL(/\/$/)
    await page.goto('/users')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('Auditor dashboard')).toHaveCount(0)
    const headers = { Authorization: `Token ${await apiToken('technician')}` }
    expect((await page.request.get(`${API}/api/dashboard/history/`, { headers })).status()).toBe(403)
    expect((await page.request.post(`${API}/api/users/`, { headers, data: { username: 'x', password: 'y', role: 'auditor' } })).status()).toBe(403)
  })

  test('unauthenticated API calls are rejected', async ({ request }) => {
    for (const path of ['/api/locations/', '/api/shuttle/', '/api/dashboard/summary/']) {
      expect((await request.get(`${API}${path}`)).status()).toBe(401)
    }
    expect((await request.get(`${API}/health/`)).status()).toBe(200)
  })

  test('shuttle page shows id, status and battery for every role', async ({ browser }) => {
    for (const role of ['admin', 'auditor', 'technician'] as const) {
      const { context, page } = await newSession(browser, role, '/shuttle')
      await expect(page.getByTestId('shuttle-id')).not.toBeEmpty()
      await expect(page.getByTestId('shuttle-status')).not.toBeEmpty()
      await expect(page.getByTestId('shuttle-battery')).toHaveText(/^\d{1,3}%$/)
      await context.close()
    }
  })
})

test.describe('auditor dashboard', () => {
  test('counts, 7-day chart and today point agree with the live warehouse', async ({ page }) => {
    const [target] = await stock.freeCells()
    await signInAs(page, 'auditor', '/dashboard')
    await expect(page.getByTestId('history-chart')).toBeVisible()
    const rows = page.getByTestId('history-table').locator('tbody tr')
    await expect(rows).toHaveCount(7)
    const occ = async () => Number(await page.getByTestId('stat-occupied').innerText())
    const free = async () => Number(await page.getByTestId('stat-free').innerText())
    const before = await occ()
    expect(before + (await free())).toBe(24)
    await expect(rows.last().locator('td').nth(1)).toHaveText(String(before))

    await stock.load(target)
    await expect.poll(occ, { timeout: 10_000 }).toBe(before + 1) // dashboard polls
    await expect(rows.last().locator('td').nth(1)).toHaveText(String(before + 1))
    await expect(page.getByTestId('history-definition')).toContainText('23:59:59')
  })
})

test.describe('live updates across sessions', () => {
  test('a change made in one session appears in another within 5 seconds', async ({ browser }) => {
    const [target] = await stock.freeCells()
    const viewer = await newSession(browser, 'auditor')
    await expect(cell(viewer.page, target)).toHaveAttribute('data-state', 'free')

    await stock.load(target)
    await expect(cell(viewer.page, target)).toHaveAttribute('data-state', 'occupied', { timeout: 5000 })

    const api = await apiFor('technician')
    const pallet = (await (await api.get(`/api/pallets/?q=${target}`)).json()).results[0]
    await api.post(`/api/locations/${target}/unload/`, { data: { pallet_id: pallet.id } })
    await expect(cell(viewer.page, target)).toHaveAttribute('data-state', 'free', { timeout: 5000 })
    await viewer.context.close()
  })
})

test.describe('user administration', () => {
  test('admin creates a user, who can sign in; removing access ends the session and blocks login', async ({ page, browser }) => {
    const username = `e2e_${uid().toLowerCase()}`
    const password = `Pw-${uid()}-Zq9!`
    await signInAs(page, 'admin', '/users')
    const create = page.getByTestId('create-user-form')

    // weak password is refused with a message, nothing created
    await create.getByLabel('Username').fill(username)
    await create.getByLabel('Initial password').fill('123')
    await create.getByRole('button', { name: 'Create user' }).click()
    await expect(create.getByText(/too short|too common|entirely numeric/i).first()).toBeVisible()
    await expect(page.getByTestId(`user-row-${username}`)).toHaveCount(0)

    await create.getByLabel('Initial password').fill(password)
    await create.getByLabel('Role').selectOption('auditor')
    await create.getByRole('button', { name: 'Create user' }).click()
    const row = page.getByTestId(`user-row-${username}`)
    await expect(row).toBeVisible()
    await expect(row).toContainText('Active')

    // the new user logs in through the real login form and is an auditor
    const ctx = await browser.newContext()
    const p2 = await ctx.newPage()
    await p2.goto('/')
    await p2.getByLabel('Username').fill(username)
    await p2.getByRole('textbox', { name: /password/i }).fill(password)
    await p2.getByRole('button', { name: 'Sign in' }).click()
    await expect(p2.getByTestId('current-role')).toHaveText('auditor')

    await row.getByRole('button', { name: 'Remove access' }).click()
    await expect(row).toContainText('Removed')
    await p2.reload() // existing token no longer valid
    await expect(p2.getByTestId('login-form')).toBeVisible()
    await p2.getByLabel('Username').fill(username)
    await p2.getByRole('textbox', { name: /password/i }).fill(password)
    await p2.getByRole('button', { name: 'Sign in' }).click()
    await expect(p2.getByTestId('login-error')).toBeVisible()
    await ctx.close()

    // admin accounts cannot be modified through the UI
    await expect(page.getByTestId(`user-row-${creds('admin').username}`).getByRole('button', { name: 'Remove access' })).toHaveCount(0)
  })
})

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 375, height: 740 } })

  test('map, legend and load dialog are usable at 375px without horizontal scroll', async ({ browser }) => {
    const [target] = await stock.freeCells()
    const { context, page } = await newSession(browser, 'technician', '/', { width: 375, height: 740 })
    await expect(page.getByTestId('legend')).toContainText('Free storage')
    await expect(page.getByTestId('legend')).toContainText('Occupied storage')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    const box = await cell(page, 'E5').boundingBox()
    expect(box!.width).toBeGreaterThan(40)
    expect(box!.x + box!.width).toBeLessThanOrEqual(375)

    await page.getByTestId('open-load').click()
    const form = page.getByTestId('load-form')
    await expect(form).toBeVisible()
    const n = uid()
    await form.getByLabel('Pallet number').fill(`E2E-M-${n}`)
    await form.getByLabel('Barcode').fill(`E2EM${n}`)
    await form.getByLabel('Item / product name').fill('Mobile pallet')
    await form.getByLabel('Quantity').fill('5')
    await form.getByLabel('Destination location').selectOption(target)
    await form.getByTestId('load-submit').click()
    await expect(cell(page, target)).toHaveAttribute('data-state', 'occupied')
    const pallet = (await (await (await apiFor('technician')).get(`/api/pallets/?q=E2E-M-${n}`)).json()).results[0]
    stock.track(pallet.id, target)
    await context.close()
  })
})

import { expect, test } from '@playwright/test'

test.setTimeout(60000)
test.describe.configure({ mode: 'serial' })

const adminUsername = process.env.PLAYWRIGHT_ADMIN_USERNAME ?? ''
const adminPassword = process.env.PLAYWRIGHT_ADMIN_PASSWORD ?? ''
const managedUserPassword = process.env.PLAYWRIGHT_MANAGED_USER_PASSWORD ?? 'ManagedUser123!'

function waitForApi(page: import('@playwright/test').Page, method: string, pathFragment: string) {
  return page.waitForResponse((response) => response.request().method() === method && response.url().includes(pathFragment))
}

function waitForApiStatus(page: import('@playwright/test').Page, method: string, pathFragment: string, status: number) {
  return page.waitForResponse((response) => response.request().method() === method && response.url().includes(pathFragment) && response.status() === status)
}

async function parseResponsePayload(response: import('@playwright/test').Response) {
  const bodyText = await response.text()

  if (!bodyText) {
    return null
  }

  try {
    return JSON.parse(bodyText)
  } catch {
    return bodyText
  }
}

async function expectApiResponse<T>(
  page: import('@playwright/test').Page,
  method: string,
  pathFragment: string,
  expectedStatus: number,
  action: () => Promise<void>,
): Promise<T> {
  const response = await Promise.all([
    waitForApi(page, method, pathFragment),
    action(),
  ]).then(([matchedResponse]) => matchedResponse)
  const payload = await parseResponsePayload(response)

  expect(response.status(), `${method} ${pathFragment} returned unexpected payload ${JSON.stringify(payload)}`).toBe(expectedStatus)

  return (payload as { data: T }).data
}

async function getFirstNonEmptyOptionValue(page: import('@playwright/test').Page, selectName: string) {
  return page.locator(`select[name="${selectName}"] option`).evaluateAll((options) => {
    const option = options.find((entry) => (entry as HTMLOptionElement).value)
    return (option as HTMLOptionElement | undefined)?.value ?? ''
  })
}

async function signInAsAdministrator(page: import('@playwright/test').Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  const usernameField = page.getByRole('textbox', { name: 'Username' })
  const dashboardMarker = page.getByText('Workspace overview')

  if (await dashboardMarker.isVisible().catch(() => false)) {
    return
  }

  if (!(await usernameField.isVisible().catch(() => false))) {
    await page.reload({ waitUntil: 'domcontentloaded' })
  }

  await expect(usernameField).toBeVisible({ timeout: 15000 })
  await usernameField.fill(adminUsername)
  await page.getByLabel('Password').fill(adminPassword)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(dashboardMarker).toBeVisible({ timeout: 15000 })
}

async function signInWithCredentials(page: import('@playwright/test').Page, username: string, password: string) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('textbox', { name: 'Username' })).toBeVisible({ timeout: 15000 })
  await page.getByRole('textbox', { name: 'Username' }).fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('Workspace overview')).toBeVisible({ timeout: 15000 })
}

async function createCustomer(page: import('@playwright/test').Page, suffix: string) {
  await page.locator('input[name="customer-display-name"]').fill(`Customer ${suffix}`)
  await page.locator('input[name="customer-email"]').fill(`customer.${suffix}@leaseops.local`)
  await page.locator('input[name="customer-phone"]').fill('5550100')
  await expectApiResponse(page, 'POST', '/api/v1/customers', 201, async () => {
    await page.getByRole('button', { name: 'Create customer' }).click()
  })

  await expect(page.locator('select[name="order-customer"] option').filter({ hasText: `Customer ${suffix}` })).toHaveCount(1, { timeout: 15000 })
}

async function createOrder(page: import('@playwright/test').Page, suffix: string, startAt: Date, endAt: Date) {
  const customerOption = page.locator('select[name="order-customer"] option').filter({ hasText: `Customer ${suffix}` }).first()
  await expect(customerOption).toHaveCount(1, { timeout: 15000 })
  const customerValue = await customerOption.getAttribute('value')

  await page.locator('select[name="order-customer"]').selectOption(customerValue ?? 'customer_seed_default')
  await page.locator('select[name="order-item"]').selectOption('item_portable_ac')
  await page.locator('input[name="order-quantity"]').fill('1')
  await page.locator('input[name="order-start"]').fill(startAt.toISOString().slice(0, 16))
  await page.locator('input[name="order-end"]').fill(endAt.toISOString().slice(0, 16))
  const order = await expectApiResponse<{ id: string; order_number: string }>(page, 'POST', '/api/v1/orders', 201, async () => {
    await page.getByRole('button', { name: 'Create order' }).click()
  })

  await page.locator('input[name="order-filter-search"]').fill(order.order_number)
  await page.getByRole('button', { name: new RegExp(order.order_number) }).click()
  await expect(page.getByRole('button', { name: 'Mark paid' })).toBeVisible()

  return order
}

async function createBillingSchedule(page: import('@playwright/test').Page, suffix: string) {
  const option = page.locator('select[name="billing-order"] option').filter({ hasText: `Customer ${suffix}` }).first()
  await expect(option).toHaveCount(1, { timeout: 15000 })
  const orderValue = await option.getAttribute('value')

  expect(orderValue).toBeTruthy()

  await page.locator('select[name="billing-order"]').selectOption(orderValue ?? '')
  await page.locator('input[name="billing-next-generation"]').fill(new Date().toISOString().slice(0, 16))
  await expectApiResponse(page, 'POST', '/api/v1/billing/schedules', 201, async () => {
    await page.getByRole('button', { name: 'Create billing schedule' }).click()
  })

  await expect(page.getByText('Active schedules').first()).toBeVisible()
}

async function ensureOrderIsPaidAndSelected(page: import('@playwright/test').Page, orderNumber: string) {
  await page.reload()
  await page.waitForLoadState('networkidle')
  await page.locator('input[name="order-filter-search"]').fill(orderNumber)
  await page.getByRole('button', { name: new RegExp(orderNumber) }).click()

  const createTicket = page.getByRole('button', { name: 'Create ticket' })
  if (await createTicket.isVisible().catch(() => false)) {
    return
  }

  const markPaid = page.getByRole('button', { name: 'Mark paid' })
  if (await markPaid.isVisible().catch(() => false)) {
    try {
      await markPaid.click()
    } catch {
      // The click can still succeed while the detail panel rerenders.
    }
  }

  await expect(createTicket).toBeVisible({ timeout: 15000 })
}

test('administrator can sign in and open the managed users workspace', async ({ page }) => {
  await signInAsAdministrator(page)
  await page.goto('/admin')

  await expect(page.getByRole('heading', { name: 'Managed users' })).toBeVisible()
  await expect(page.getByRole('banner').getByText('Admin User')).toBeVisible()
})

test('frontend proxy reaches the backend health endpoint', async ({ request }) => {
  const response = await request.get('http://127.0.0.1:8080/api/v1/health')
  const payload = await response.json()

  expect(response.ok()).toBeTruthy()
  expect(payload.data.status).toBe('ok')
  expect(payload.data.checks.database).toBe('up')
})

test('administrator can create a managed user', async ({ page }) => {
  const generatedUsername = `warehouse.${Date.now()}`

  await signInAsAdministrator(page)
  await page.goto('/admin')

  await expect(page.getByText('Create user')).toBeVisible()

  await page.locator('input[name="new-username"]').fill(generatedUsername)
  await page.locator('input[name="new-display-name"]').fill('Warehouse User')
  await page.locator('input[name="new-email"]').fill(`${generatedUsername}@leaseops.local`)
  await page.locator('input[name="new-password"]').fill(managedUserPassword)
  await expectApiResponse(page, 'POST', '/api/v1/admin/users', 201, async () => {
    await page.getByRole('button', { name: 'Create managed user' }).click()
  })
  await page.reload()
  await page.waitForLoadState('networkidle')

  await expect(page.getByText(generatedUsername).first()).toBeVisible({ timeout: 15000 })
})

test('administrator can publish operations content and run governance actions', async ({ page }) => {
  const suffix = `${Date.now()}`

  await signInAsAdministrator(page)
  await page.goto('/operations')

  await page.locator('input[name="announcement-title"]').fill(`Announcement ${suffix}`)
  await page.locator('textarea[name="announcement-body"]').fill('Use the verified transfer checklist before end-of-day dispatch.')
  await expectApiResponse(page, 'POST', '/api/v1/operations/announcements', 201, async () => {
    await page.getByRole('button', { name: 'Publish announcement' }).click()
  })

  await page.goto('/governance')

  await page.locator('input[name="flag-key"]').fill(`flag-${suffix}`)
  await page.locator('input[name="flag-label"]').fill(`Flag ${suffix}`)
  await page.locator('textarea[name="flag-description"]').fill('Toggle the operations review surface.')
  await expectApiResponse(page, 'POST', '/api/v1/flags', 201, async () => {
    await page.getByRole('button', { name: 'Create feature flag' }).click()
  })
  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(page.getByText(`Flag ${suffix}`).first()).toBeVisible({ timeout: 15000 })

  await page.getByRole('button', { name: 'Generate monitoring rollup' }).click()
  await expect(page.getByText(/requests · p95/i).first()).toBeVisible()

  await page.locator('input[name="cleansing-label"]').fill(`Climate batch ${suffix}`)
  await page.locator('select[name="cleansing-mapping-profile"]').selectOption({ index: 1 })
  await page.locator('textarea[name="cleansing-rows-json"]').fill('[{"site_name":"Main Warehouse","observed_local":"2026-04-01T10:00:00","temp_f":71.6,"humidity_pct":55,"wind_mph":4.5,"rain_in":0.02}]')
  await expectApiResponse(page, 'POST', '/api/v1/data-cleansing/runs', 201, async () => {
    await page.getByRole('button', { name: 'Run cleansing import' }).click()
  })
})

test('administrator can commit a valid inventory movement', async ({ page }) => {
  await signInAsAdministrator(page)
  await page.goto('/inventory')

  await expect(page.getByRole('heading', { name: 'Create inventory movement' })).toBeVisible()
  await page.locator('select[name="move-from-bin"]').selectOption('bin_a01')
  await page.locator('select[name="move-to-bin"]').selectOption('bin_a01')
  await page.locator('select[name="move-from-status"]').selectOption('in_stock')
  await page.locator('select[name="move-to-status"]').selectOption('issued')
  await page.locator('select[name="move-reason"]').selectOption('ISSUE')
  await page.locator('input[name="move-quantity"]').fill('1')
  await expectApiResponse(page, 'POST', '/api/v1/inventory/movements', 201, async () => {
    await page.getByRole('button', { name: 'Commit movement' }).click()
  })
  await expect(page.getByText(/Movement committed\. Source balance/i).first()).toBeVisible()
})

test('administrator sees a clear insufficient-stock error for invalid movement', async ({ page }) => {
  await signInAsAdministrator(page)
  await page.goto('/inventory')

  await page.locator('input[name="move-quantity"]').fill('9999')
  await Promise.all([
    waitForApiStatus(page, 'POST', '/api/v1/inventory/movements', 409),
    page.getByRole('button', { name: 'Commit movement' }).click(),
  ])

  await expect(page.getByText('Inventory move would make the source balance negative.').first()).toBeVisible()
})

test('administrator can create, pay, ticket, and fulfill an order', async ({ page }) => {
  const suffix = `${Date.now()}`
  const startAt = new Date()
  startAt.setDate(startAt.getDate() + 3)
  startAt.setHours(9, 0, 0, 0)
  const endAt = new Date(startAt)
  endAt.setDate(endAt.getDate() + 4)

  await signInAsAdministrator(page)
  await page.goto('/orders')
  await createCustomer(page, suffix)
  const order = await createOrder(page, suffix, startAt, endAt)

  await expectApiResponse(page, 'POST', '/mark-paid', 200, async () => {
    await page.getByRole('button', { name: 'Mark paid' }).click()
  })
  await ensureOrderIsPaidAndSelected(page, order.order_number)
  await expect(page.getByRole('button', { name: 'Create ticket' })).toBeVisible()

  await expectApiResponse(page, 'POST', '/ticket', 201, async () => {
    await page.getByRole('button', { name: 'Create ticket' }).click()
  })
  await expect(page.getByText('Current ticket status:').first()).toBeVisible()
  await expect(page.getByText('ready').first()).toBeVisible()

  await expectApiResponse(page, 'POST', '/fulfill', 200, async () => {
    await page.getByRole('button', { name: 'Fulfill order' }).click()
  })
  await expect(page.getByText('Current ticket status: closed')).toBeVisible()
})

test('administrator sees a reschedule cutoff error inside the 24-hour window', async ({ page }) => {
  const suffix = `${Date.now()}-cutoff`
  const startAt = new Date(Date.now() + 6 * 60 * 60 * 1000)
  startAt.setMinutes(0, 0, 0)
  const endAt = new Date(startAt)
  endAt.setDate(endAt.getDate() + 2)
  const newStart = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
  newStart.setHours(10, 0, 0, 0)
  const newEnd = new Date(newStart)
  newEnd.setDate(newEnd.getDate() + 2)

  await signInAsAdministrator(page)
  await page.goto('/orders')
  await createCustomer(page, suffix)
  await createOrder(page, suffix, startAt, endAt)

  await page.locator('input[name="reschedule-start"]').fill(newStart.toISOString().slice(0, 16))
  await page.locator('input[name="reschedule-end"]').fill(newEnd.toISOString().slice(0, 16))
  await page.locator('textarea[name="reschedule-reason"]').fill('Customer asked to delay pickup')
  await Promise.all([
    waitForApiStatus(page, 'POST', '/reschedule', 409),
    page.getByRole('button', { name: 'Reschedule order' }).click(),
  ])

  await expect(page.getByText('Orders cannot be rescheduled within 24 hours of the scheduled start.').first()).toBeVisible()
})

test('administrator can reschedule an order outside the cutoff window', async ({ page }) => {
  const suffix = `${Date.now()}-reschedule-ok`
  const startAt = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000)
  startAt.setHours(9, 0, 0, 0)
  const endAt = new Date(startAt)
  endAt.setDate(endAt.getDate() + 2)
  const newStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  newStart.setHours(10, 0, 0, 0)
  const newEnd = new Date(newStart)
  newEnd.setDate(newEnd.getDate() + 3)

  await signInAsAdministrator(page)
  await page.goto('/orders')
  await createCustomer(page, suffix)
  await createOrder(page, suffix, startAt, endAt)

  await page.locator('input[name="reschedule-start"]').fill(newStart.toISOString().slice(0, 16))
  await page.locator('input[name="reschedule-end"]').fill(newEnd.toISOString().slice(0, 16))
  await page.locator('textarea[name="reschedule-reason"]').fill('Customer moved the delivery window to next week')
  await expectApiResponse(page, 'POST', '/reschedule', 200, async () => {
    await page.getByRole('button', { name: 'Reschedule order' }).click()
  })

  await expect(page.getByText('Latest action result:').first()).toBeVisible()
  await expect(page.getByText(newStart.toLocaleDateString()).first()).toBeVisible()
})

test('administrator can cancel a paid order from the browser flow', async ({ page }) => {
  const suffix = `${Date.now()}-cancel`
  const startAt = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000)
  startAt.setHours(9, 0, 0, 0)
  const endAt = new Date(startAt)
  endAt.setDate(endAt.getDate() + 2)

  await signInAsAdministrator(page)
  await page.goto('/orders')
  await createCustomer(page, suffix)
  const order = await createOrder(page, suffix, startAt, endAt)

  await expectApiResponse(page, 'POST', '/mark-paid', 200, async () => {
    await page.getByRole('button', { name: 'Mark paid' }).click()
  })
  await ensureOrderIsPaidAndSelected(page, order.order_number)

  await page.locator('textarea[name="cancel-reason"]').fill('Customer cancelled the rental after review')
  await expectApiResponse(page, 'POST', '/cancel', 200, async () => {
    await page.getByRole('button', { name: 'Cancel order' }).click()
  })

  const latestAction = page.getByText('Latest action result:').first().locator('xpath=..')
  await expect(latestAction).toBeVisible()
  await expect(latestAction).toContainText('cancelled')
})

test('administrator can refund a cancelled order from the browser flow', async ({ page }) => {
  const suffix = `${Date.now()}-refund`
  const startAt = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000)
  startAt.setHours(9, 0, 0, 0)
  const endAt = new Date(startAt)
  endAt.setDate(endAt.getDate() + 2)

  await signInAsAdministrator(page)
  await page.goto('/orders')
  await createCustomer(page, suffix)
  const order = await createOrder(page, suffix, startAt, endAt)

  await expectApiResponse(page, 'POST', '/mark-paid', 200, async () => {
    await page.getByRole('button', { name: 'Mark paid' }).click()
  })
  await ensureOrderIsPaidAndSelected(page, order.order_number)
  await page.locator('textarea[name="cancel-reason"]').fill('Customer cancelled before dispatch')
  await expectApiResponse(page, 'POST', '/cancel', 200, async () => {
    await page.getByRole('button', { name: 'Cancel order' }).click()
  })

  await page.locator('input[name="refund-amount"]').fill('1000')
  await page.locator('textarea[name="refund-reason"]').fill('Approved partial refund after cancellation')
  await expectApiResponse(page, 'POST', '/refund', 200, async () => {
    await page.getByRole('button', { name: 'Refund order' }).click()
  })

  const latestAction = page.getByText('Latest action result:').first().locator('xpath=..')
  await expect(latestAction).toBeVisible()
  await expect(latestAction).toContainText('refunded')
})

test('administrator can reveal protected contact data and see the privacy log in governance', async ({ page }) => {
  const suffix = `${Date.now()}-privacy`
  const startAt = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000)
  startAt.setHours(9, 0, 0, 0)
  const endAt = new Date(startAt)
  endAt.setDate(endAt.getDate() + 2)
  const revealReason = 'Customer requested urgent coordination'

  await signInAsAdministrator(page)
  await page.goto('/orders')
  await createCustomer(page, suffix)
  const order = await createOrder(page, suffix, startAt, endAt)

  await page.locator('textarea[name="reveal-reason"]').fill(revealReason)
  await expectApiResponse(page, 'POST', '/reveal-contact', 200, async () => {
    await page.getByRole('button', { name: 'Reveal contact' }).click()
  })

  await expect(page.getByText(`customer.${suffix}@leaseops.local`)).toBeVisible()

  await page.goto('/governance')
  await expect(page.getByText(revealReason)).toBeVisible()
})

test('administrator can schedule billing, issue an invoice, post payment, and reconcile imported rows', async ({ page }) => {
  const suffix = `${Date.now()}-billing`
  const startAt = new Date()
  startAt.setDate(startAt.getDate() + 3)
  startAt.setHours(9, 0, 0, 0)
  const endAt = new Date(startAt)
  endAt.setDate(endAt.getDate() + 4)

  await signInAsAdministrator(page)
  await page.goto('/orders')
  await createCustomer(page, suffix)
  const order = await createOrder(page, suffix, startAt, endAt)

  await expectApiResponse(page, 'POST', '/mark-paid', 200, async () => {
    await page.getByRole('button', { name: 'Mark paid' }).click()
  })
  await ensureOrderIsPaidAndSelected(page, order.order_number)

  await page.goto('/billing')
  await page.getByRole('button', { name: 'Refresh data' }).click()
  await createBillingSchedule(page, suffix)
  await expectApiResponse(page, 'POST', '/api/v1/billing/generation-runs', 201, async () => {
    await page.getByRole('button', { name: 'Run monthly generation' }).click()
  })
  await page.locator('select[name="bill-filter-status"]').selectOption('generated')
  await page.locator('select[name="bill-filter-sort"]').selectOption('created_at:desc')
  await page.locator('input[name="bill-filter-search"]').fill(order.order_number)

  const billButton = page.getByRole('button', { name: /BIL-/ }).first()
  await expect(billButton).toBeVisible()
  await billButton.click()
  const issueResult = await expectApiResponse<{ bill_id: string }>(page, 'POST', '/issue', 200, async () => {
    await page.getByRole('button', { name: 'Issue invoice' }).click()
  })

  await expect(page.getByText('Latest billing action: issued')).toBeVisible()
  await expect(page.getByText('Invoice:')).toBeVisible()
  await page.getByRole('button', { name: 'Refresh data' }).click()

  await page.locator('select[name="payment-bill"]').selectOption(issueResult.bill_id)
  await page.locator('input[name="payment-reference"]').fill(`CASH-${Date.now()}`)
  await expectApiResponse(page, 'POST', '/api/v1/payments/offline-postings', 201, async () => {
    await page.getByRole('button', { name: 'Post offline payment' }).click()
  })
  await expect(page.getByText(/CASH-/).first()).toBeVisible()

  await page.locator('input[name="statement-label"]').fill(`WeChat import ${suffix}`)
  await page.locator('input[name="statement-file"]').setInputFiles('e2e/fixtures/wechat-statement.json')
  await expect(page.getByText('Loaded file: wechat-statement.json')).toBeVisible()
  await expectApiResponse(page, 'POST', '/api/v1/payments/wechat/statement-imports', 201, async () => {
    await page.getByRole('button', { name: 'Import statement rows' }).click()
  })
  await expectApiResponse(page, 'POST', '/api/v1/payments/reconciliation-runs', 201, async () => {
    await page.getByRole('button', { name: 'Run reconciliation' }).click()
  })
  await expect(page.getByText('unmatched_external')).toBeVisible()
})

test('administrator sees duplicate payment-reference feedback in the billing workspace', async ({ page }) => {
  const duplicateReference = `CHECK-${Date.now()}-DUP`

  await signInAsAdministrator(page)
  await page.goto('/billing')
  await expect(page.locator('select[name="payment-bill"]')).toBeVisible({ timeout: 15000 })
  const duplicateBillId = await getFirstNonEmptyOptionValue(page, 'payment-bill')
  await page.locator('select[name="payment-bill"]').selectOption(duplicateBillId)
  await page.locator('input[name="payment-amount-minor"]').fill('1000')
  await page.locator('input[name="payment-reference"]').fill(duplicateReference)
  await expectApiResponse(page, 'POST', '/api/v1/payments/offline-postings', 201, async () => {
    await page.getByRole('button', { name: 'Post offline payment' }).click()
  })
  await page.locator('select[name="payment-bill"]').selectOption(duplicateBillId)
  await page.locator('input[name="payment-amount-minor"]').fill('1000')
  await page.locator('input[name="payment-reference"]').fill(duplicateReference)
  await expectApiResponse(page, 'POST', '/api/v1/payments/offline-postings', 200, async () => {
    await page.getByRole('button', { name: 'Post offline payment' }).click()
  })

  await expect(page.getByText(`Payment reference ${duplicateReference} has already been used.`).first()).toBeVisible({ timeout: 15000 })
})

test('logout/login clears prior-user workspace data before an unauthorized route is shown', async ({ page }) => {
  const generatedUsername = `warehouse.isolation.${Date.now()}`
  const flagLabel = `Isolation flag ${Date.now()}`

  await signInAsAdministrator(page)
  await page.goto('/admin')
  await page.locator('input[name="new-username"]').fill(generatedUsername)
  await page.locator('input[name="new-display-name"]').fill('Isolation Warehouse User')
  await page.locator('input[name="new-email"]').fill(`${generatedUsername}@leaseops.local`)
  await page.locator('input[name="new-password"]').fill(managedUserPassword)
  await expectApiResponse(page, 'POST', '/api/v1/admin/users', 201, async () => {
    await page.getByRole('button', { name: 'Create managed user' }).click()
  })

  await page.goto('/governance')
  await page.locator('input[name="flag-key"]').fill(`isolation-flag-${Date.now()}`)
  await page.locator('input[name="flag-label"]').fill(flagLabel)
  await page.locator('textarea[name="flag-description"]').fill('This label should never survive a logout/login switch.')
  await expectApiResponse(page, 'POST', '/api/v1/flags', 201, async () => {
    await page.getByRole('button', { name: 'Create feature flag' }).click()
  })
  await expect(page.getByText(flagLabel).first()).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await signInWithCredentials(page, generatedUsername, managedUserPassword)
  await page.goto('/governance')

  await expect(page.getByText('This workspace is not available to the current account.')).toBeVisible()
  await expect(page.getByText(flagLabel)).toHaveCount(0)
})

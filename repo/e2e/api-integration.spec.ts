import { createHmac, randomUUID } from 'node:crypto'

import { expect, test } from '@playwright/test'

const adminUsername = process.env.PLAYWRIGHT_ADMIN_USERNAME ?? ''
const adminPassword = process.env.PLAYWRIGHT_ADMIN_PASSWORD ?? ''
const managedUserPassword = process.env.PLAYWRIGHT_MANAGED_USER_PASSWORD ?? 'ManagedUser123!'

function signRequest(accessToken: string, method: string, path: string, timestamp: string, nonce: string, body: unknown) {
  const payload = [method.toUpperCase(), path, timestamp, nonce, JSON.stringify(body ?? {})].join('\n')
  return createHmac('sha256', accessToken).update(payload).digest('hex')
}

async function login(request: import('@playwright/test').APIRequestContext, username: string, password: string) {
  const response = await request.post('/api/v1/auth/login', {
    data: { username, password },
  })
  const payload = await response.json()

  expect(response.status()).toBe(200)
  expect(payload.data.login_status).toBe('authenticated')

  return payload.data as {
    access_token: string
    csrf_token: string
    user: { id: string }
  }
}

async function signedPost(
  request: import('@playwright/test').APIRequestContext,
  accessToken: string,
  csrfToken: string,
  path: string,
  body: unknown,
) {
  const nonce = randomUUID()
  const timestamp = Date.now().toString()
  return request.post(path, {
    data: body,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'X-CSRF-Token': csrfToken,
      'X-LeaseOps-Nonce': nonce,
      'X-LeaseOps-Signature': signRequest(accessToken, 'POST', path, timestamp, nonce, body),
      'X-LeaseOps-Timestamp': timestamp,
    },
  })
}

test('live API supports non-admin self sessions and admin session revocation', async ({ playwright }) => {
  const adminContext = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:8080' })
  const adminLogin = await login(adminContext, adminUsername, adminPassword)
  const username = `customer.api.${Date.now()}`

  const createUserResponse = await signedPost(adminContext, adminLogin.access_token, adminLogin.csrf_token, '/api/v1/admin/users', {
    username,
    display_name: 'Customer API User',
    email: `${username}@leaseops.local`,
    password: managedUserPassword,
    require_mfa: false,
    roles: ['customer_service_agent'],
  })
  const createUserPayload = await createUserResponse.json()

  expect(createUserResponse.status()).toBe(201)

  const userContext = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:8080' })
  const userLogin = await login(userContext, username, managedUserPassword)
  const selfSessionsResponse = await userContext.get('/api/v1/auth/sessions', {
    headers: {
      Authorization: `Bearer ${userLogin.access_token}`,
    },
  })

  expect(selfSessionsResponse.status()).toBe(200)
  expect((await selfSessionsResponse.json()).data.length).toBeGreaterThan(0)

  const revokeAllResponse = await signedPost(
    adminContext,
    adminLogin.access_token,
    adminLogin.csrf_token,
    `/api/v1/admin/users/${createUserPayload.data.id}/sessions/revoke-all`,
    {},
  )

  expect(revokeAllResponse.status()).toBe(200)
})

test('live API exposes inventory traceability and runtime evaluation endpoints', async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:8080' })
  const loginPayload = await login(request, adminUsername, adminPassword)
  const authHeaders = {
    Authorization: `Bearer ${loginPayload.access_token}`,
  }

  const snapshotsResponse = await request.get('/api/v1/inventory/snapshots', { headers: authHeaders })
  const snapshotsPayload = await snapshotsResponse.json()

  expect(snapshotsResponse.status()).toBe(200)
  expect(snapshotsPayload.data.length).toBeGreaterThan(0)

  const snapshotDetailResponse = await request.get(`/api/v1/inventory/snapshots/${snapshotsPayload.data[0].id}`, { headers: authHeaders })
  const pointInTimeResponse = await request.get('/api/v1/inventory/point-in-time-balance?as_of=2026-04-01T10:00:00.000Z', { headers: authHeaders })
  const flagEvalResponse = await request.get('/api/v1/flags/evaluations', { headers: authHeaders })
  const experimentEvalResponse = await request.get('/api/v1/experiments/evaluations', { headers: authHeaders })

  expect(snapshotDetailResponse.status()).toBe(200)
  expect((await snapshotDetailResponse.json()).data.id).toBe(snapshotsPayload.data[0].id)
  expect(pointInTimeResponse.status()).toBe(200)
  expect(flagEvalResponse.status()).toBe(200)
  expect(experimentEvalResponse.status()).toBe(200)
})

test('live API rejects one of two concurrent inventory moves that would overdraw the source bin', async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:8080' })
  const loginPayload = await login(request, adminUsername, adminPassword)
  const authHeaders = {
    Authorization: `Bearer ${loginPayload.access_token}`,
  }

  const balancesResponse = await request.get('/api/v1/inventory/balances', { headers: authHeaders })
  const balancesPayload = await balancesResponse.json()
  const sourceBalance = balancesPayload.data.find((entry: { item_id: string; bin_id: string; status: string }) =>
    entry.item_id === 'item_portable_ac' && entry.bin_id === 'bin_a01' && entry.status === 'in_stock')

  expect(balancesResponse.status()).toBe(200)
  expect(sourceBalance).toBeTruthy()

  const quantity = Math.floor(Number(sourceBalance.quantity) / 2) + 1
  const movementPayload = {
    item_id: 'item_portable_ac',
    quantity,
    from_bin_id: 'bin_a01',
    from_status: 'in_stock',
    to_bin_id: 'bin_b01',
    to_status: 'in_transit',
    reason_code: 'TRANSFER',
  }

  const [firstResponse, secondResponse] = await Promise.all([
    signedPost(request, loginPayload.access_token, loginPayload.csrf_token, '/api/v1/inventory/movements', movementPayload),
    signedPost(request, loginPayload.access_token, loginPayload.csrf_token, '/api/v1/inventory/movements', movementPayload),
  ])

  const statuses = [firstResponse.status(), secondResponse.status()].sort((left, right) => left - right)
  expect(statuses).toEqual([201, 409])

  const updatedBalancesResponse = await request.get('/api/v1/inventory/balances', { headers: authHeaders })
  const updatedBalancesPayload = await updatedBalancesResponse.json()
  const updatedSource = updatedBalancesPayload.data.find((entry: { item_id: string; bin_id: string; status: string }) =>
    entry.item_id === 'item_portable_ac' && entry.bin_id === 'bin_a01' && entry.status === 'in_stock')

  expect(Number(updatedSource.quantity)).toBe(Number(sourceBalance.quantity) - quantity)
})

test('live API scopes billing schedules for customer-service users to their own business records', async ({ playwright }) => {
  const adminContext = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:8080' })
  const adminLogin = await login(adminContext, adminUsername, adminPassword)
  const username = `customer.schedule.${Date.now()}`

  const createUserResponse = await signedPost(adminContext, adminLogin.access_token, adminLogin.csrf_token, '/api/v1/admin/users', {
    username,
    display_name: 'Customer Schedule User',
    email: `${username}@leaseops.local`,
    password: managedUserPassword,
    require_mfa: false,
    roles: ['customer_service_agent'],
  })

  expect(createUserResponse.status()).toBe(201)

  const userContext = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:8080' })
  const userLogin = await login(userContext, username, managedUserPassword)
  const schedulesResponse = await userContext.get('/api/v1/billing/schedules', {
    headers: {
      Authorization: `Bearer ${userLogin.access_token}`,
    },
  })
  const schedulesPayload = await schedulesResponse.json()

  expect(schedulesResponse.status()).toBe(200)
  expect(schedulesPayload.data).toEqual([])
})

test('live API reports duplicate offline payment references idempotently', async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:8080' })
  const loginPayload = await login(request, adminUsername, adminPassword)
  const duplicateReference = `API-DUP-${Date.now()}`

  const createBillResponse = await signedPost(request, loginPayload.access_token, loginPayload.csrf_token, '/api/v1/bills', {
    customer_id: 'customer_seed_default',
    bill_type: 'supplemental',
    amount_minor: 2500,
    due_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    description: 'Duplicate reference integration bill',
  })
  const createBillPayload = await createBillResponse.json()

  expect(createBillResponse.status()).toBe(201)

  const billId = createBillPayload.data[0].id as string
  const paymentPayload = {
    customer_id: 'customer_seed_default',
    bill_ids: [billId],
    payment_method: 'cash',
    amount: { amount_minor: 1000, currency: 'USD' },
    payment_reference: duplicateReference,
    posted_at: new Date().toISOString(),
  }

  const firstPostResponse = await signedPost(request, loginPayload.access_token, loginPayload.csrf_token, '/api/v1/payments/offline-postings', paymentPayload)
  const duplicatePostResponse = await signedPost(request, loginPayload.access_token, loginPayload.csrf_token, '/api/v1/payments/offline-postings', paymentPayload)

  expect(firstPostResponse.status()).toBe(201)
  expect(duplicatePostResponse.status()).toBe(200)
  expect((await duplicatePostResponse.json()).data).toMatchObject({
    result: 'duplicate_reference',
    payment_reference: duplicateReference,
  })
})

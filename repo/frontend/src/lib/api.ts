import type { ApiErrorResponse, ApiSuccess } from '@leaseops/shared'

function resolveApiBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL ?? ''
}

async function signRequest(
  accessToken: string,
  method: string,
  path: string,
  timestamp: string,
  nonce: string,
  body: unknown,
): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(accessToken),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const payload = [method.toUpperCase(), path, timestamp, nonce, JSON.stringify(body ?? {})].join('\n')
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))

  return Array.from(new Uint8Array(signature))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
}

export function getReadableCookie(name: string): string {
  const cookie = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${name}=`))

  return cookie ? decodeURIComponent(cookie.split('=').slice(1).join('=')) : ''
}

export async function getJson<T>(
  path: string,
  options: {
    accessToken?: string
    withCredentials?: boolean
  } = {},
): Promise<T> {
  return requestJson<T>(path, {
    method: 'GET',
    accessToken: options.accessToken,
    withCredentials: options.withCredentials,
  })
}

export async function requestJson<T>(
  path: string,
  options: {
    method: 'GET' | 'POST'
    body?: unknown
    accessToken?: string
    csrfToken?: string
    signed?: boolean
    withCredentials?: boolean
  },
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }

  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`
  }

  if (options.csrfToken) {
    headers['X-CSRF-Token'] = options.csrfToken
  }

  let body: string | undefined

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  if (options.signed) {
    if (!options.accessToken) {
      throw new Error('Signed requests require an access token.')
    }

    const nonce = crypto.randomUUID()
    const timestamp = Date.now().toString()

    headers['X-LeaseOps-Nonce'] = nonce
    headers['X-LeaseOps-Timestamp'] = timestamp
    headers['X-LeaseOps-Signature'] = await signRequest(
      options.accessToken,
      options.method,
      path,
      timestamp,
      nonce,
      options.body,
    )
  }

  const response = await fetch(`${resolveApiBaseUrl()}${path}`, {
    method: options.method,
    headers,
    body,
    credentials: options.withCredentials === false ? 'same-origin' : 'include',
  })

  if (!response.ok) {
    const errorPayload = (await response.json()) as ApiErrorResponse

    if (response.status === 401 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('leaseops:session-invalid'))
    }

    throw new Error(errorPayload.error.message)
  }

  const payload = (await response.json()) as ApiSuccess<T>
  return payload.data
}

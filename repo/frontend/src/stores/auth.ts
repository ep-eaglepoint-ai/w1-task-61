import type {
  AppRole,
  AuthLoginMfaPayload,
  AuthLoginSuccessPayload,
  AuthenticatedUser,
  ManagedSessionSummary,
  MfaEnrollmentStartPayload,
  MfaEnrollmentCompletePayload,
  SessionSummary,
  UserSummary,
} from '@leaseops/shared'
import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'

import { getJson, getReadableCookie, requestJson } from '@/lib/api'
import { resetDomainStores } from '@/stores/reset'

export const useAuthStore = defineStore('auth', () => {
  const accessToken = shallowRef('')
  const csrfToken = shallowRef('')
  const currentUser = shallowRef<AuthenticatedUser | null>(null)
  const sessions = shallowRef<SessionSummary[]>([])
  const managedSessions = shallowRef<ManagedSessionSummary[]>([])
  const users = shallowRef<UserSummary[]>([])
  const loginState = shallowRef<'idle' | 'submitting' | 'mfa_required' | 'mfa_setup_required' | 'authenticated'>('idle')
  const authError = shallowRef('')
  const mfaTicket = shallowRef('')
  const mfaSecretBase32 = shallowRef('')
  const mfaOtpauthUri = shallowRef('')
  const mfaRecoveryCodes = shallowRef<string[]>([])
  const accountMfaSetupOpen = shallowRef(false)
  const sessionState = shallowRef<'bootstrapping' | 'transitioning' | 'ready'>('bootstrapping')
  let sessionBootstrapPromise: Promise<void> | null = null

  const isAuthenticated = computed(() => currentUser.value !== null && accessToken.value.length > 0)
  const isAdministrator = computed(() => currentUser.value?.roles.includes('administrator') ?? false)
  const isSessionReady = computed(() => sessionState.value === 'ready')
  const isSessionTransitioning = computed(() => sessionState.value !== 'ready')

  function hasPermission(permission: string): boolean {
    return currentUser.value?.permissions.includes(permission) ?? false
  }

  function clearAuth() {
    accessToken.value = ''
    csrfToken.value = ''
    currentUser.value = null
    sessions.value = []
    managedSessions.value = []
    users.value = []
    mfaTicket.value = ''
    mfaSecretBase32.value = ''
    mfaOtpauthUri.value = ''
    mfaRecoveryCodes.value = []
    accountMfaSetupOpen.value = false
    loginState.value = 'idle'
  }

  async function resetSessionState() {
    resetDomainStores()
    clearAuth()
  }

  function applyEnrollment(payload: MfaEnrollmentStartPayload | AuthLoginMfaPayload, source: 'login' | 'account') {
    mfaTicket.value = payload.mfa_ticket
    mfaSecretBase32.value = 'secret_base32' in payload ? payload.secret_base32 : payload.enrollment?.secret_base32 ?? ''
    mfaOtpauthUri.value = 'otpauth_uri' in payload ? payload.otpauth_uri : payload.enrollment?.otpauth_uri ?? ''
    mfaRecoveryCodes.value = 'recovery_codes' in payload ? payload.recovery_codes : payload.enrollment?.recovery_codes ?? []
    accountMfaSetupOpen.value = source === 'account'
    if (source === 'account' && currentUser.value) {
      currentUser.value = {
        ...currentUser.value,
        mfa_enrolled: false,
      }
    }
    if (source === 'login') {
      loginState.value = 'mfa_setup_required'
    }
  }

  function applyAuth(payload: AuthLoginSuccessPayload) {
    accessToken.value = payload.access_token
    csrfToken.value = payload.csrf_token
    currentUser.value = payload.user
    loginState.value = 'authenticated'
    authError.value = ''
  }

  async function establishAuthenticatedSession(payload: AuthLoginSuccessPayload) {
    sessionState.value = 'transitioning'
    await resetSessionState()
    applyAuth(payload)
    await loadUserData()
    sessionState.value = 'ready'
  }

  async function bootstrapSession() {
    sessionState.value = 'bootstrapping'
    const cookieCsrf = getReadableCookie('leaseops_csrf_token')

    if (!cookieCsrf) {
      await resetSessionState()
      sessionState.value = 'ready'
      return
    }

    try {
      const payload = await requestJson<AuthLoginSuccessPayload>('/api/v1/auth/refresh', {
        method: 'POST',
        csrfToken: cookieCsrf,
        withCredentials: true,
      })
      await establishAuthenticatedSession(payload)
    } catch {
      await resetSessionState()
      sessionState.value = 'ready'
    }
  }

  async function ensureSessionBootstrapped() {
    if (sessionState.value === 'ready') {
      return
    }

    if (!sessionBootstrapPromise) {
      sessionBootstrapPromise = bootstrapSession().finally(() => {
        sessionBootstrapPromise = null
      })
    }

    await sessionBootstrapPromise
  }

  async function login(username: string, password: string) {
    loginState.value = 'submitting'
    authError.value = ''

    try {
      const payload = await requestJson<AuthLoginSuccessPayload | AuthLoginMfaPayload>('/api/v1/auth/login', {
        method: 'POST',
        body: {
          username,
          password,
        },
      })

      if (payload.login_status === 'mfa_required') {
        mfaTicket.value = payload.mfa_ticket
        loginState.value = 'mfa_required'
        return
      }

      if (payload.login_status === 'mfa_enrollment_required') {
        applyEnrollment(payload, 'login')
        return
      }

      await establishAuthenticatedSession(payload as AuthLoginSuccessPayload)
    } catch (error) {
      authError.value = error instanceof Error ? error.message : 'Unable to sign in.'
      loginState.value = 'idle'
      sessionState.value = 'ready'
    }
  }

  async function verifyMfa(code: string) {
    authError.value = ''

    try {
      const payload = await requestJson<AuthLoginSuccessPayload>('/api/v1/auth/mfa/verify', {
        method: 'POST',
        body: {
          mfa_ticket: mfaTicket.value,
          code,
        },
      })

      await establishAuthenticatedSession(payload)
    } catch (error) {
      authError.value = error instanceof Error ? error.message : 'Unable to verify the MFA code.'
      sessionState.value = 'ready'
    }
  }

  async function startMfaEnrollment() {
    if (!accessToken.value || !csrfToken.value) {
      return
    }

    authError.value = ''

    try {
      const payload = await requestJson<MfaEnrollmentStartPayload>('/api/v1/auth/mfa/enrollment/start', {
        method: 'POST',
        accessToken: accessToken.value,
        csrfToken: csrfToken.value,
        signed: true,
        body: {},
      })
      applyEnrollment(payload, 'account')
    } catch (error) {
      authError.value = error instanceof Error ? error.message : 'Unable to start MFA enrollment.'
    }
  }

  async function resetOwnMfa() {
    if (!accessToken.value || !csrfToken.value) {
      return
    }

    authError.value = ''

    try {
      const payload = await requestJson<MfaEnrollmentStartPayload>('/api/v1/auth/mfa/reset', {
        method: 'POST',
        accessToken: accessToken.value,
        csrfToken: csrfToken.value,
        signed: true,
        body: {},
      })
      applyEnrollment(payload, 'account')
    } catch (error) {
      authError.value = error instanceof Error ? error.message : 'Unable to reset MFA enrollment.'
    }
  }

  async function completeMfaEnrollment(code: string) {
    authError.value = ''
    const accountFlow = accountMfaSetupOpen.value && loginState.value === 'authenticated'

    try {
      const payload = await requestJson<MfaEnrollmentCompletePayload>('/api/v1/auth/mfa/enrollment/complete', {
        method: 'POST',
        body: {
          mfa_ticket: mfaTicket.value,
          code,
        },
      })
      mfaRecoveryCodes.value = payload.recovery_codes
      if (accountFlow) {
        accountMfaSetupOpen.value = false
        await fetchCurrentUser()
        await loadUsers()
      } else {
        loginState.value = 'mfa_required'
      }
    } catch (error) {
      authError.value = error instanceof Error ? error.message : 'Unable to complete MFA enrollment.'
    }
  }

  async function fetchCurrentUser() {
    if (!accessToken.value) {
      return
    }

    currentUser.value = await getJson<AuthenticatedUser>('/api/v1/auth/me', {
      accessToken: accessToken.value,
    })
  }

  async function loadSessions() {
    if (!accessToken.value) {
      return
    }

    sessions.value = await getJson<SessionSummary[]>('/api/v1/auth/sessions', {
      accessToken: accessToken.value,
    })
  }

  async function loadUsers() {
    if (!accessToken.value || !isAdministrator.value) {
      return
    }

    users.value = await getJson<UserSummary[]>('/api/v1/admin/users', {
      accessToken: accessToken.value,
    })
  }

  async function loadManagedSessions() {
    if (!accessToken.value || !isAdministrator.value) {
      managedSessions.value = []
      return
    }

    managedSessions.value = await getJson<ManagedSessionSummary[]>('/api/v1/admin/sessions', {
      accessToken: accessToken.value,
    })
  }

  async function loadUserData() {
    await fetchCurrentUser()
    await loadSessions()
    await loadManagedSessions()
    await loadUsers()
  }

  async function createUser(input: {
    username: string
    display_name: string
    email: string
    password: string
    require_mfa: boolean
    roles: AppRole[]
  }) {
    if (!accessToken.value || !csrfToken.value) {
      return
    }

    await requestJson<UserSummary>('/api/v1/admin/users', {
      method: 'POST',
      accessToken: accessToken.value,
      csrfToken: csrfToken.value,
      signed: true,
      body: input,
    })

    await loadUsers()
  }

  async function revokeSession(sessionId: string) {
    if (!accessToken.value || !csrfToken.value) {
      return
    }

    await requestJson<{ success: boolean }>(`/api/v1/auth/sessions/${sessionId}/revoke`, {
      method: 'POST',
      accessToken: accessToken.value,
      csrfToken: csrfToken.value,
      signed: true,
      body: {},
    })

    await loadSessions()
    await loadManagedSessions()
  }

  async function resetUserMfa(userId: string) {
    if (!accessToken.value || !csrfToken.value) {
      return
    }

    await requestJson<UserSummary>(`/api/v1/admin/users/${userId}/mfa/reset`, {
      method: 'POST',
      accessToken: accessToken.value,
      csrfToken: csrfToken.value,
      signed: true,
      body: {},
    })

    await loadUsers()
  }

  async function logout() {
    sessionState.value = 'transitioning'

    if (!accessToken.value || !csrfToken.value) {
      await resetSessionState()
      sessionState.value = 'ready'
      return
    }

    try {
      await requestJson<{ success: boolean }>('/api/v1/auth/logout', {
        method: 'POST',
        accessToken: accessToken.value,
        csrfToken: csrfToken.value,
        signed: true,
        body: {},
      })
    } finally {
      await resetSessionState()
      sessionState.value = 'ready'
    }
  }

  async function handleSessionInvalidation() {
    sessionState.value = 'transitioning'
    await resetSessionState()
    sessionState.value = 'ready'
  }

  return {
    accessToken,
    authError,
    accountMfaSetupOpen,
    currentUser,
    csrfToken,
    ensureSessionBootstrapped,
    hasPermission,
    handleSessionInvalidation,
    isAdministrator,
    isAuthenticated,
    isSessionReady,
    isSessionTransitioning,
    loginState,
    managedSessions,
    resetSessionState,
    sessions,
    sessionState,
    users,
    bootstrapSession,
    clearAuth,
    createUser,
    completeMfaEnrollment,
    loadUserData,
    loadManagedSessions,
    loadUsers,
    login,
    logout,
    mfaOtpauthUri,
    mfaRecoveryCodes,
    mfaSecretBase32,
    revokeSession,
    resetUserMfa,
    resetOwnMfa,
    startMfaEnrollment,
    verifyMfa,
  }
})

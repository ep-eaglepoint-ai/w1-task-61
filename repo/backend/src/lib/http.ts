import type { ApiErrorResponse, ApiMeta, ApiSuccess } from '@leaseops/shared'

function createMeta(correlationId: string): ApiMeta {
  return {
    correlation_id: correlationId,
    timestamp: new Date().toISOString(),
  }
}

export function createSuccess<T>(data: T, correlationId: string): ApiSuccess<T> {
  return {
    data,
    meta: createMeta(correlationId),
  }
}

export function createError(
  correlationId: string,
  code: string,
  message: string,
  details: Record<string, unknown> | undefined,
  retriable: boolean,
): ApiErrorResponse {
  return {
    error: {
      code,
      message,
      details,
      retriable,
    },
    meta: createMeta(correlationId),
  }
}

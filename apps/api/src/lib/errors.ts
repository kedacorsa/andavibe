import { type ErrorCode, ERROR_STATUS } from '@andavibe/shared';

const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  validation_failed: 'Datos inválidos',
  unauthenticated: 'Debes iniciar sesión',
  mfa_required: 'Falta validar el doble factor',
  forbidden: 'No tienes permiso para esta acción',
  csrf_failed: 'La petición no pasó la verificación de seguridad',
  not_found: 'No encontrado',
  conflict: 'El recurso ya existe o está en un estado que no lo permite',
  payload_too_large: 'La petición es demasiado grande',
  not_publishable: 'Falta información para publicar',
  rate_limited: 'Demasiadas peticiones. Intenta más tarde',
  internal_error: 'Ocurrió un error inesperado',
  unavailable: 'Servicio no disponible',
};

export interface ErrorDetail {
  path?: string;
  code: string;
  message?: string;
}

/** The only error the API throws on purpose. Anything else becomes internal_error. */
export class AppError extends Error {
  readonly status: number;
  /** For 429: seconds the client should wait, sent as Retry-After. */
  retryAfterSeconds?: number;

  constructor(
    readonly code: ErrorCode,
    message: string = DEFAULT_MESSAGES[code],
    readonly details: ErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'AppError';
    this.status = ERROR_STATUS[code];
  }

  toBody() {
    return { error: { code: this.code, message: this.message, details: this.details } };
  }
}

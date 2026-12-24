import { ERROR_CODE, type AppErrorCode, type AppErrorDto } from './types'

export class AppError extends Error {
  public readonly code: AppErrorCode
  public readonly details?: Record<string, unknown>

  constructor(code: AppErrorCode, message: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.details = details
  }

  public toDto(): AppErrorDto {
    return {
      code: this.code,
      message: this.message,
      ...(this.details ? { details: this.details } : {}),
    }
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(ERROR_CODE.VALIDATION_ERROR, message, details)
    this.name = 'ValidationError'
  }
}

export class ForbiddenRoleError extends AppError {
  constructor(message = 'Недостаточно прав для выполнения операции.') {
    super(ERROR_CODE.FORBIDDEN_ROLE, message)
    this.name = 'ForbiddenRoleError'
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(ERROR_CODE.NOT_FOUND, message)
    this.name = 'NotFoundError'
  }
}

export class ConflictDuplicateError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(ERROR_CODE.CONFLICT_DUPLICATE, message, details)
    this.name = 'ConflictDuplicateError'
  }
}

export class DeleteHasChildrenError extends AppError {
  constructor(message: string, details: { pipes_count: number; sample_labels: string[] }) {
    super(ERROR_CODE.DELETE_HAS_CHILDREN, message, details)
    this.name = 'DeleteHasChildrenError'
  }
}

export class FileInvalidError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(ERROR_CODE.FILE_INVALID, message, details)
    this.name = 'FileInvalidError'
  }
}

export function serializeAppError(err: unknown): AppErrorDto {
  if (err instanceof AppError) {
    return err.toDto()
  }
  return {
    code: ERROR_CODE.INTERNAL_ERROR,
    message: 'Внутренняя ошибка приложения. Повторите попытку или проверьте журнал.',
  }
}

export const LOG_LEVEL = {
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
} as const

export type LogLevel = (typeof LOG_LEVEL)[keyof typeof LOG_LEVEL]

function emit(level: LogLevel, message: string, context?: Record<string, unknown>): void {
  const ts = new Date().toISOString()
  const payload = context ? ` ${JSON.stringify(context)}` : ''
  const line = `[${ts}] [${level}] ${message}${payload}`
  if (level === LOG_LEVEL.ERROR) {
    process.stderr.write(`${line}\n`)
  } else {
    process.stdout.write(`${line}\n`)
  }
}

export const logger = {
  info: (message: string, context?: Record<string, unknown>) => emit(LOG_LEVEL.INFO, message, context),
  warn: (message: string, context?: Record<string, unknown>) => emit(LOG_LEVEL.WARN, message, context),
  error: (message: string, context?: Record<string, unknown>) => emit(LOG_LEVEL.ERROR, message, context),
}

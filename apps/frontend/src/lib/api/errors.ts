export interface FieldError {
  field: string;
  message: string;
}

export interface ErrorBody {
  message?: string;
  errors?: FieldError[];
}

export class ApiError extends Error {
  readonly status: number;
  /** `ValidationError.errors[]` — present on 400s, absent everywhere else. */
  readonly errors: FieldError[];
  readonly body: ErrorBody | null;

  constructor(status: number, body: ErrorBody | null) {
    super(body?.message ?? `Request failed (${status})`);
    this.name = 'ApiError';
    this.status = status;
    this.errors = body?.errors ?? [];
    this.body = body;
  }

  /**
   * The single hook that lets any form render inline validation without per-form code.
   * Bean-validation failures and the service-level domain checks both land in `errors[]` with a
   * `field` matching the request DTO's property name.
   */
  fieldError(name: string): string | undefined {
    return this.errors.find((e) => e.field === name)?.message;
  }
}

export type Failure = { status: number; body: ErrorBody | null };
export type Result<T> = { data: T; error: null } | { data: null; error: Failure };
export function failure(error: unknown): Failure {
  if (error instanceof ApiError) return { status: error.status, body: error.body };
  return { status: 0, body: { message: 'The server could not be reached.' } };
}
export function restore(error: Failure | null) {
  return error ? new ApiError(error.status, error.body) : null;
}

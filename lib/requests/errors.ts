const httpStatus = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  invalid_input: 400,
  real_bank: 400,
  invalid_transition: 409,
  missing_fields: 409,
  stale_version: 409,
  conflict: 409,
  too_many: 429,
} as const;

export type ErrorCode = keyof typeof httpStatus;

export class RequestError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
  get httpStatus() {
    return httpStatus[this.code];
  }
}

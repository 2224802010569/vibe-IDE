export const CODING_ERROR_CODES = {
  FILE_CONFLICT: 'FILE_CONFLICT',
  PATH_OUTSIDE_ROOT: 'PATH_OUTSIDE_ROOT',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  BINARY_FILE: 'BINARY_FILE',
  NOT_FOUND: 'NOT_FOUND',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  INVALID_OPERATION: 'INVALID_OPERATION',
  INVALID_PAYLOAD: 'INVALID_PAYLOAD',
} as const;

export type CodingErrorCode =
  (typeof CODING_ERROR_CODES)[keyof typeof CODING_ERROR_CODES];

export class CodingError extends Error {
  readonly code: CodingErrorCode;

  constructor(params: {
    readonly code: CodingErrorCode;
    readonly message: string;
  }) {
    super(params.message);
    this.code = params.code;
  }
}

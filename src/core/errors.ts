/** Base class of every error this SDK throws. */
export class NoburiError extends Error {
    /** HTTP status, or 0 when the API was not reached. */
    readonly status: number;
    /** Error type from the API (`validation_error`…), `connection_error` when the API was not reached. */
    readonly type: string;
    /** Error code from the API, such as `domain_not_verified`. */
    readonly code: string;
    /** The request field at fault, for a validation error. */
    readonly param: string | null;
    /** Page of the documentation about this error. */
    readonly docUrl: string | null;
    /** X-Request-Id header, to quote when asking for help. */
    readonly requestId: string | null;
    /** Seconds to wait before retrying, for a 429. */
    readonly retryAfter: number | null;

    constructor(
        message: string,
        details: {
            status: number;
            type: string;
            code: string;
            param?: string | null;
            docUrl?: string | null;
            requestId?: string | null;
            retryAfter?: number | null;
            cause?: unknown;
        },
    ) {
        super(message, { cause: details.cause });
        this.name = new.target.name;
        this.status = details.status;
        this.type = details.type;
        this.code = details.code;
        this.param = details.param ?? null;
        this.docUrl = details.docUrl ?? null;
        this.requestId = details.requestId ?? null;
        this.retryAfter = details.retryAfter ?? null;
    }
}

export class ApiError extends NoburiError {}
export class AuthenticationError extends ApiError {}
export class PermissionError extends ApiError {}
export class NotFoundError extends ApiError {}
export class IdempotencyError extends ApiError {}
export class ValidationError extends ApiError {}
export class InsufficientCreditsError extends ApiError {}
export class RateLimitError extends ApiError {}
/** The API could not be reached: network failure or timeout. */
export class ConnectionError extends NoburiError {}
/** A webhook signature did not match, or was too old. */
export class SignatureVerificationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'SignatureVerificationError';
    }
}

export function errorForStatus(status: number): typeof ApiError {
    switch (status) {
        case 401:
            return AuthenticationError;
        case 402:
            return InsufficientCreditsError;
        case 403:
            return PermissionError;
        case 404:
            return NotFoundError;
        case 409:
            return IdempotencyError;
        case 422:
            return ValidationError;
        case 429:
            return RateLimitError;
        default:
            return ApiError;
    }
}

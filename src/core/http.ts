import { ConnectionError, errorForStatus } from './errors.js';

export const VERSION = '0.1.0';
const DEFAULT_BASE_URL = 'https://send.noburi.space';

export interface ClientOptions {
    /** API key, `ps_live_…` or `ps_test_…`. Defaults to NOBURI_SEND_API_KEY, then PULSESEND_API_KEY. */
    apiKey?: string;
    /** Defaults to NOBURI_SEND_BASE_URL, then https://send.noburi.space. The client adds /api/v1. */
    baseUrl?: string;
    /** Milliseconds before a request is abandoned. Default 30 000. */
    timeout?: number;
    /** Retries after a 429, a 5xx or a network error. Default 2. */
    maxRetries?: number;
    /** fetch implementation, for tests or a proxy. Defaults to the global fetch. */
    fetch?: typeof fetch;
}

export interface RequestOptions {
    /** Header `Idempotency-Key`: the same key within 24 h returns the first response. */
    idempotencyKey?: string;
    /** Abort the request. */
    signal?: AbortSignal;
}

export interface RequestInput {
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    path: string;
    query?: object;
    body?: unknown;
    form?: FormData;
    options?: RequestOptions;
    /** Allow retries even without an idempotency key (set for GET). */
    retryable?: boolean;
}

const env = (name: string): string | undefined =>
    typeof process !== 'undefined' ? process.env?.[name] : undefined;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class HttpClient {
    private readonly apiKey: string;
    private readonly baseUrl: string;
    private readonly timeout: number;
    private readonly maxRetries: number;
    private readonly fetchImpl: typeof fetch;

    constructor(options: ClientOptions = {}) {
        if (typeof window !== 'undefined' && typeof document !== 'undefined') {
            throw new Error(
                'Noburi Send: the API key is secret, use this client on the server only.',
            );
        }

        const apiKey =
            options.apiKey ??
            env('NOBURI_SEND_API_KEY') ??
            env('PULSESEND_API_KEY');

        if (!apiKey) {
            throw new Error(
                'Noburi Send: pass an apiKey or set the NOBURI_SEND_API_KEY environment variable.',
            );
        }

        this.apiKey = apiKey;
        this.baseUrl = (
            options.baseUrl ??
            env('NOBURI_SEND_BASE_URL') ??
            env('PULSESEND_BASE_URL') ??
            DEFAULT_BASE_URL
        ).replace(/\/+$/, '');
        this.timeout = options.timeout ?? 30_000;
        this.maxRetries = Math.max(0, options.maxRetries ?? 2);
        this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
    }

    async request<T>(input: RequestInput): Promise<T> {
        const url = new URL(`${this.baseUrl}/api/v1${input.path}`);

        for (const [key, value] of Object.entries(input.query ?? {})) {
            if (value === undefined || value === null) continue;
            url.searchParams.set(key, String(value));
        }

        const headers: Record<string, string> = {
            Authorization: `Bearer ${this.apiKey}`,
            Accept: 'application/json',
            'User-Agent': `noburi-send-node/${VERSION}`,
        };
        let body: BodyInit | undefined;

        if (input.form) {
            body = input.form;
        } else if (input.body !== undefined) {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(input.body);
        }

        const key = input.options?.idempotencyKey;
        if (key) headers['Idempotency-Key'] = key;

        const canRetry = input.retryable === true || Boolean(key);

        for (let attempt = 0; ; attempt++) {
            const last = attempt >= this.maxRetries || !canRetry;

            try {
                const response = await this.fetchImpl(url, {
                    method: input.method,
                    headers,
                    body,
                    signal: this.signal(input.options?.signal),
                });

                if (response.ok) {
                    return response.status === 204
                        ? (undefined as T)
                        : ((await response.json()) as T);
                }

                const retriable =
                    response.status === 429 || response.status >= 500;

                if (retriable && !last) {
                    await sleep(
                        this.delay(
                            attempt,
                            response.headers.get('Retry-After'),
                        ),
                    );
                    continue;
                }

                throw await this.toError(response);
            } catch (error) {
                if (
                    error instanceof Error &&
                    error.name === 'AbortError' &&
                    input.options?.signal?.aborted
                ) {
                    throw error;
                }
                if (
                    error instanceof ConnectionError ||
                    !(error instanceof Error) ||
                    'status' in error
                ) {
                    throw error;
                }
                if (!last) {
                    await sleep(this.delay(attempt, null));
                    continue;
                }
                throw new ConnectionError(`Noburi Send: ${error.message}`, {
                    status: 0,
                    type: 'connection_error',
                    code: 'connection_error',
                    cause: error,
                });
            }
        }
    }

    private signal(user?: AbortSignal): AbortSignal {
        const timeout = AbortSignal.timeout(this.timeout);
        return user && typeof AbortSignal.any === 'function'
            ? AbortSignal.any([user, timeout])
            : (user ?? timeout);
    }

    private delay(attempt: number, retryAfter: string | null): number {
        const seconds = retryAfter ? Number(retryAfter) : NaN;
        if (Number.isFinite(seconds) && seconds >= 0)
            return Math.min(seconds, 30) * 1000;
        return (
            Math.min(500 * 2 ** attempt, 8000) * (0.75 + Math.random() * 0.5)
        );
    }

    private async toError(response: Response) {
        let parsed: { error?: Record<string, string | null> } = {};
        try {
            parsed = (await response.json()) as typeof parsed;
        } catch {
            // Not JSON: keep the defaults below.
        }
        const e = parsed.error ?? {};
        const retryAfter = Number(response.headers.get('Retry-After'));
        const Cls = errorForStatus(response.status);

        return new Cls(e.message ?? `HTTP ${response.status}`, {
            status: response.status,
            type: e.type ?? 'api_error',
            code: e.code ?? 'unknown',
            param: e.param ?? null,
            docUrl: e.doc_url ?? null,
            requestId: response.headers.get('X-Request-Id'),
            retryAfter:
                Number.isFinite(retryAfter) &&
                response.headers.has('Retry-After')
                    ? retryAfter
                    : null,
        });
    }
}

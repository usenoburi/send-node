import type { HttpClient, RequestOptions } from '../core/http.js';
import { paginate } from '../core/pagination.js';
import type { Page, PageResult } from '../core/pagination.js';
import type {
    Email,
    ListParams,
    SendEmailParams,
    UpdateEmailParams,
} from '../types.js';

export class Emails {
    constructor(private readonly http: HttpClient) {}

    /**
     * Queue one email. An idempotency key is generated when you give none, so a retry
     * after a network error never sends twice.
     */
    send(
        params: SendEmailParams,
        options: RequestOptions = {},
    ): Promise<Email> {
        return this.http.request<Email>({
            method: 'POST',
            path: '/emails',
            body: params,
            options: {
                ...options,
                idempotencyKey: options.idempotencyKey ?? crypto.randomUUID(),
            },
        });
    }

    /** Queue up to 100 emails at once. Attachments are not supported in a batch. */
    batch(
        params: SendEmailParams[],
        options: RequestOptions = {},
    ): Promise<Page<Email>> {
        return this.http.request<Page<Email>>({
            method: 'POST',
            path: '/emails/batch',
            body: params,
            options: {
                ...options,
                idempotencyKey: options.idempotencyKey ?? crypto.randomUUID(),
            },
        });
    }

    get(id: string, options?: RequestOptions): Promise<Email> {
        return this.http.request<Email>({
            method: 'GET',
            path: `/emails/${id}`,
            options,
            retryable: true,
        });
    }

    list(params: ListParams = {}): PageResult<Email> {
        return paginate((cursor) =>
            this.http.request<Page<Email>>({
                method: 'GET',
                path: '/emails',
                query: { ...params, cursor: cursor ?? params.cursor },
                retryable: true,
            }),
        );
    }

    /** Reschedule a scheduled email. */
    update(
        id: string,
        params: UpdateEmailParams,
        options?: RequestOptions,
    ): Promise<Email> {
        return this.http.request<Email>({
            method: 'PATCH',
            path: `/emails/${id}`,
            body: params,
            options,
        });
    }

    cancel(id: string, options?: RequestOptions): Promise<Email> {
        return this.http.request<Email>({
            method: 'POST',
            path: `/emails/${id}/cancel`,
            options,
        });
    }

    attachments(
        id: string,
        options?: RequestOptions,
    ): Promise<Page<Record<string, unknown>>> {
        return this.http.request({
            method: 'GET',
            path: `/emails/${id}/attachments`,
            options,
            retryable: true,
        });
    }
}

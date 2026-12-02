import type { HttpClient, RequestOptions } from '../core/http.js';
import { paginate } from '../core/pagination.js';
import type { Page, PageResult } from '../core/pagination.js';
import type {
    Domain,
    FileObject,
    ListParams,
    Template,
    Webhook,
} from '../types.js';

/** Shared behaviour of the resources that follow the same list/get/create/update/delete shape. */
abstract class Resource<T> {
    protected abstract readonly path: string;

    constructor(protected readonly http: HttpClient) {}

    list(params: ListParams = {}): PageResult<T> {
        return paginate((cursor) =>
            this.http.request<Page<T>>({
                method: 'GET',
                path: this.path,
                query: { ...params, cursor: cursor ?? params.cursor },
                retryable: true,
            }),
        );
    }

    get(id: string, options?: RequestOptions): Promise<T> {
        return this.http.request<T>({
            method: 'GET',
            path: `${this.path}/${id}`,
            options,
            retryable: true,
        });
    }

    create(
        params: Record<string, unknown>,
        options?: RequestOptions,
    ): Promise<T> {
        return this.http.request<T>({
            method: 'POST',
            path: this.path,
            body: params,
            options,
        });
    }

    update(
        id: string,
        params: Record<string, unknown>,
        options?: RequestOptions,
    ): Promise<T> {
        return this.http.request<T>({
            method: 'PATCH',
            path: `${this.path}/${id}`,
            body: params,
            options,
        });
    }

    delete(id: string, options?: RequestOptions): Promise<void> {
        return this.http.request<void>({
            method: 'DELETE',
            path: `${this.path}/${id}`,
            options,
        });
    }
}

export class Domains extends Resource<Domain> {
    protected readonly path = '/domains';

    verify(id: string, options?: RequestOptions): Promise<Domain> {
        return this.http.request<Domain>({
            method: 'POST',
            path: `/domains/${id}/verify`,
            options,
        });
    }
}

export class Templates extends Resource<Template> {
    protected readonly path = '/templates';

    publish(id: string, options?: RequestOptions): Promise<Template> {
        return this.http.request<Template>({
            method: 'POST',
            path: `/templates/${id}/publish`,
            options,
        });
    }

    render(
        id: string,
        params: { data?: Record<string, unknown>; version?: number } = {},
        options?: RequestOptions,
    ): Promise<Record<string, unknown>> {
        return this.http.request({
            method: 'POST',
            path: `/templates/${id}/render`,
            body: params,
            options,
        });
    }

    versions(
        id: string,
        options?: RequestOptions,
    ): Promise<Page<Record<string, unknown>>> {
        return this.http.request({
            method: 'GET',
            path: `/templates/${id}/versions`,
            options,
            retryable: true,
        });
    }
}

export class Webhooks extends Resource<Webhook> {
    protected readonly path = '/webhooks';

    rotateSecret(id: string, options?: RequestOptions): Promise<Webhook> {
        return this.http.request<Webhook>({
            method: 'POST',
            path: `/webhooks/${id}/rotate-secret`,
            options,
        });
    }

    /** Send a `webhook.test` event to the endpoint. */
    test(
        id: string,
        options?: RequestOptions,
    ): Promise<Record<string, unknown>> {
        return this.http.request({
            method: 'POST',
            path: `/webhooks/${id}/test`,
            options,
        });
    }
}

export class Files {
    constructor(private readonly http: HttpClient) {}

    /** Upload a file (multipart). Reference it later in an email by its `file_…` id. */
    create(
        content: Blob | Uint8Array,
        params: { filename: string; contentType?: string },
        options?: RequestOptions,
    ): Promise<FileObject> {
        const blob =
            content instanceof Blob
                ? content
                : new Blob([content as BlobPart], { type: params.contentType });
        const form = new FormData();
        form.set('file', blob, params.filename);
        if (params.contentType) form.set('content_type', params.contentType);

        return this.http.request<FileObject>({
            method: 'POST',
            path: '/files',
            form,
            options,
        });
    }

    list(params: ListParams = {}): PageResult<FileObject> {
        return paginate((cursor) =>
            this.http.request<Page<FileObject>>({
                method: 'GET',
                path: '/files',
                query: { ...params, cursor: cursor ?? params.cursor },
                retryable: true,
            }),
        );
    }

    get(id: string, options?: RequestOptions): Promise<FileObject> {
        return this.http.request<FileObject>({
            method: 'GET',
            path: `/files/${id}`,
            options,
            retryable: true,
        });
    }

    delete(id: string, options?: RequestOptions): Promise<void> {
        return this.http.request<void>({
            method: 'DELETE',
            path: `/files/${id}`,
            options,
        });
    }
}

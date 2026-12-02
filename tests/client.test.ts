import { describe, expect, it, vi } from 'vitest';

import {
    NoburiSend,
    NotFoundError,
    RateLimitError,
    ValidationError,
} from '../src/index.js';

const json = (
    body: unknown,
    status = 200,
    headers: Record<string, string> = {},
) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', ...headers },
    });

const client = (fetchImpl: typeof fetch, extra = {}) =>
    new NoburiSend({
        apiKey: 'ps_test_x',
        fetch: fetchImpl,
        maxRetries: 2,
        ...extra,
    });

describe('emails.send', () => {
    it('posts JSON with auth, user agent and a generated idempotency key', async () => {
        const fetchMock = vi.fn(async () =>
            json({ object: 'email', id: 'em_1', status: 'queued' }, 202),
        );
        const email = await client(fetchMock as never).emails.send({
            from: 'a@b.co',
            to: 'c@d.co',
            subject: 'Hi',
            html: '<p>x</p>',
        });

        expect(email.id).toBe('em_1');
        const [url, init] = fetchMock.mock.calls[0] as unknown as [
            URL,
            RequestInit,
        ];
        const headers = init.headers as Record<string, string>;
        expect(String(url)).toBe('https://send.noburi.space/api/v1/emails');
        expect(headers.Authorization).toBe('Bearer ps_test_x');
        expect(headers['User-Agent']).toMatch(/^noburi-send-node\//);
        expect(headers['Idempotency-Key']).toBeTruthy();
    });

    it('keeps the same idempotency key across retries', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                json(
                    {
                        error: {
                            type: 'api_error',
                            code: 'x',
                            message: 'boom',
                        },
                    },
                    503,
                ),
            )
            .mockResolvedValueOnce(json({ id: 'em_2' }, 202));
        await client(fetchMock as never).emails.send({ to: 'c@d.co' });

        const keys = fetchMock.mock.calls.map(
            (c) => (c[1].headers as Record<string, string>)['Idempotency-Key'],
        );
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(keys[0]).toBe(keys[1]);
    });
});

describe('errors', () => {
    it('maps a 422 to ValidationError with its details', async () => {
        const fetchMock = async () =>
            json(
                {
                    error: {
                        type: 'validation_error',
                        code: 'invalid',
                        message: 'Bad',
                        param: 'to',
                        doc_url: 'https://d',
                    },
                },
                422,
                { 'X-Request-Id': 'req_1' },
            );

        await expect(
            client(fetchMock as never).emails.get('em_1'),
        ).rejects.toMatchObject({
            constructor: ValidationError,
            param: 'to',
            requestId: 'req_1',
            docUrl: 'https://d',
        });
    });

    it('maps a 404', async () => {
        const fetchMock = async () =>
            json(
                { error: { type: 'not_found', code: 'nf', message: 'No' } },
                404,
            );
        await expect(
            client(fetchMock as never).domains.get('dom_x'),
        ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('retries a GET after a 429 and honours Retry-After', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                json({ error: { message: 'slow' } }, 429, {
                    'Retry-After': '0',
                }),
            )
            .mockResolvedValueOnce(json({ object: 'email', id: 'em_3' }));
        const email = await client(fetchMock as never).emails.get('em_3');
        expect(email.id).toBe('em_3');
    });

    it('does not retry a POST without an idempotency key', async () => {
        const fetchMock = vi.fn(async () =>
            json({ error: { message: 'slow' } }, 429, { 'Retry-After': '0' }),
        );
        await expect(
            client(fetchMock as never).domains.create({ name: 'a.co' }),
        ).rejects.toBeInstanceOf(RateLimitError);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});

describe('pagination', () => {
    it('awaits one page and iterates every page', async () => {
        const fetchMock = vi.fn(async (url: URL) =>
            url.searchParams.get('cursor')
                ? json({
                      object: 'list',
                      data: [{ id: 'em_3' }],
                      has_more: false,
                      next_cursor: null,
                  })
                : json({
                      object: 'list',
                      data: [{ id: 'em_1' }, { id: 'em_2' }],
                      has_more: true,
                      next_cursor: 'c1',
                  }),
        );
        const api = client(fetchMock as never);

        expect((await api.emails.list()).data).toHaveLength(2);

        const ids: string[] = [];
        for await (const email of api.emails.list()) ids.push(email.id);
        expect(ids).toEqual(['em_1', 'em_2', 'em_3']);
    });
});

describe('files', () => {
    it('uploads multipart', async () => {
        const fetchMock = vi.fn(async () =>
            json({ object: 'file', id: 'file_1' }, 201),
        );
        await client(fetchMock as never).files.create(new Uint8Array([1, 2]), {
            filename: 'a.pdf',
            contentType: 'application/pdf',
        });
        const init = (
            fetchMock.mock.calls[0] as unknown as [URL, RequestInit]
        )[1];
        expect(init.body).toBeInstanceOf(FormData);
    });
});

describe('construction', () => {
    it('requires an API key', () => {
        const saved = {
            a: process.env.NOBURI_SEND_API_KEY,
            b: process.env.PULSESEND_API_KEY,
        };
        delete process.env.NOBURI_SEND_API_KEY;
        delete process.env.PULSESEND_API_KEY;
        expect(() => new NoburiSend()).toThrow(/NOBURI_SEND_API_KEY/);
        Object.assign(
            process.env,
            Object.fromEntries(
                Object.entries({
                    NOBURI_SEND_API_KEY: saved.a,
                    PULSESEND_API_KEY: saved.b,
                }).filter(([, v]) => v),
            ),
        );
    });
});

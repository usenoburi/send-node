import { SignatureVerificationError } from '../core/errors.js';
import type { WebhookEvent } from '../types.js';

const encoder = new TextEncoder();

function hex(buffer: ArrayBuffer): string {
    return [...new Uint8Array(buffer)]
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

function safeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++)
        diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

/**
 * Check the `X-PulseSend-Signature` header (`t=<unix>,v1=<hex>`, HMAC-SHA256 of
 * `<t>.<raw body>`) and return the parsed event. Pass the body exactly as received.
 *
 * @throws SignatureVerificationError when the header is missing or malformed, the signature
 * does not match, or the timestamp is older than `tolerance` seconds (default 300).
 */
export async function verify(
    rawBody: string | Uint8Array,
    header: string | null | undefined,
    secret: string,
    options: { tolerance?: number } = {},
): Promise<WebhookEvent> {
    if (!header)
        throw new SignatureVerificationError('Missing signature header.');

    const parts = Object.fromEntries(
        header.split(',').map((part) => {
            const [k, ...rest] = part.trim().split('=');
            return [k, rest.join('=')];
        }),
    ) as Record<string, string | undefined>;
    const timestamp = Number(parts.t);
    const signature = parts.v1;

    if (!Number.isFinite(timestamp) || !signature) {
        throw new SignatureVerificationError('Malformed signature header.');
    }

    const tolerance = options.tolerance ?? 300;
    if (Math.abs(Date.now() / 1000 - timestamp) > tolerance) {
        throw new SignatureVerificationError(
            'Signature timestamp outside the tolerance.',
        );
    }

    const body =
        typeof rawBody === 'string' ? encoder.encode(rawBody) : rawBody;
    const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
    );
    const payload = new Uint8Array([...encoder.encode(`${parts.t}.`), ...body]);
    const expected = hex(await crypto.subtle.sign('HMAC', key, payload));

    if (!safeEqual(expected, signature)) {
        throw new SignatureVerificationError('Signature does not match.');
    }

    return JSON.parse(new TextDecoder().decode(body)) as WebhookEvent;
}

export { SignatureVerificationError };
export type { WebhookEvent, WebhookEventType } from '../types.js';

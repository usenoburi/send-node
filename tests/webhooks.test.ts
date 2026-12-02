import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { SignatureVerificationError, verify } from '../src/webhooks/index.js';
import { webhookHandler } from '../src/next.js';

const secret = 'whsec_test';
const body = JSON.stringify({ type: 'email.bounced', data: { id: 'em_1' } });
const sign = (t: number, payload = body) =>
    `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')}`;
const now = () => Math.floor(Date.now() / 1000);

describe('verify', () => {
    it('returns the event for a valid signature', async () => {
        expect((await verify(body, sign(now()), secret)).type).toBe(
            'email.bounced',
        );
        expect(
            (await verify(new TextEncoder().encode(body), sign(now()), secret))
                .type,
        ).toBe('email.bounced');
    });

    it('rejects a tampered body, a wrong secret, a stale timestamp and a bad header', async () => {
        await expect(
            verify(body + ' ', sign(now()), secret),
        ).rejects.toBeInstanceOf(SignatureVerificationError);
        await expect(verify(body, sign(now()), 'other')).rejects.toBeInstanceOf(
            SignatureVerificationError,
        );
        await expect(verify(body, sign(now() - 301), secret)).rejects.toThrow(
            /tolerance/,
        );
        await expect(verify(body, 'garbage', secret)).rejects.toThrow(
            /Malformed/,
        );
        await expect(verify(body, null, secret)).rejects.toThrow(/Missing/);
    });
});

describe('next webhookHandler', () => {
    const request = (header: string) =>
        new Request('https://app.test/api/noburi', {
            method: 'POST',
            body,
            headers: { 'x-pulsesend-signature': header },
        });

    it('dispatches verified events', async () => {
        const seen: string[] = [];
        const POST = webhookHandler({
            secret,
            on: { 'email.bounced': (e) => void seen.push(e.type) },
        });
        expect((await POST(request(sign(now())))).status).toBe(200);
        expect(seen).toEqual(['email.bounced']);
    });

    it('answers 400 on a bad signature and 500 when the handler throws', async () => {
        const POST = webhookHandler({
            secret,
            onEvent: () => {
                throw new Error('x');
            },
        });
        expect((await POST(request('t=1,v1=00'))).status).toBe(400);
        expect((await POST(request(sign(now())))).status).toBe(500);
    });
});

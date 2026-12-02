import { SignatureVerificationError, verify } from './webhooks/index.js';
import type { WebhookEvent, WebhookEventType } from './types.js';

type Handler = (event: WebhookEvent) => void | Promise<void>;

export interface WebhookHandlerOptions {
    /** Signing secret of the endpoint. Defaults to NOBURI_SEND_WEBHOOK_SECRET. */
    secret?: string;
    /** Called for every verified event. */
    onEvent?: Handler;
    /** Called for one event type, e.g. `'email.bounced': (event) => …`. */
    on?: Partial<Record<WebhookEventType, Handler>>;
    /** Seconds of clock drift accepted. Default 300. */
    tolerance?: number;
}

/**
 * Next.js route handler for Noburi Send webhooks.
 *
 * ```ts
 * // app/api/noburi/route.ts
 * import { webhookHandler } from '@noburi/send/next';
 * export const POST = webhookHandler({ on: { 'email.bounced': async (e) => { … } } });
 * ```
 *
 * Answers 400 on a bad signature (so the API does not treat it as a delivery) and 500
 * when your handler throws (so the API retries).
 */
export function webhookHandler(options: WebhookHandlerOptions) {
    return async function POST(request: Request): Promise<Response> {
        const secret =
            options.secret ??
            process.env.NOBURI_SEND_WEBHOOK_SECRET ??
            process.env.PULSESEND_WEBHOOK_SECRET;
        if (!secret) {
            return Response.json(
                { error: 'Webhook secret is not configured.' },
                { status: 500 },
            );
        }

        const rawBody = new Uint8Array(await request.arrayBuffer());
        let event: WebhookEvent;

        try {
            event = await verify(
                rawBody,
                request.headers.get('x-pulsesend-signature'),
                secret,
                { tolerance: options.tolerance },
            );
        } catch (error) {
            if (error instanceof SignatureVerificationError) {
                return Response.json({ error: error.message }, { status: 400 });
            }
            return Response.json(
                { error: 'Invalid payload.' },
                { status: 400 },
            );
        }

        try {
            await options.onEvent?.(event);
            await options.on?.[event.type]?.(event);
        } catch {
            return Response.json({ error: 'Handler failed.' }, { status: 500 });
        }

        return Response.json({ received: true });
    };
}

export { verify, SignatureVerificationError };
export type { WebhookEvent, WebhookEventType };

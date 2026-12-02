# @noburi/send

Official Node.js and TypeScript client for [Noburi Send](https://send.noburi.space), the transactional email API.
No dependencies (native `fetch`). Runs on Node 18+, Bun, Deno, Cloudflare Workers and Vercel Edge.

```bash
npm i @noburi/send
```

## Send an email

```ts
import { NoburiSend } from '@noburi/send';

const noburi = new NoburiSend(process.env.NOBURI_SEND_API_KEY); // ps_live_… or ps_test_…

const email = await noburi.emails.send(
    {
        from: 'Acme <hello@acme.com>',
        to: ['jane@example.com'],
        subject: 'Your code',
        html: '<p>482913</p>',
    },
    { idempotencyKey: `otp-${userId}` }, // optional: one is generated for you
);
```

Options: `apiKey` (else `NOBURI_SEND_API_KEY`), `baseUrl` (else `NOBURI_SEND_BASE_URL`), `timeout` (30 s), `maxRetries` (2), `fetch`.
Fields stay in snake_case, exactly like the API. A `ps_test_` key delivers nothing.

Resources: `emails`, `domains`, `templates`, `webhooks`, `files`. `list()` returns one page when awaited, and walks every page with `for await`:

```ts
for await (const domain of noburi.domains.list()) console.log(domain.name);
```

Errors are thrown: `AuthenticationError` (401), `InsufficientCreditsError` (402), `PermissionError` (403), `NotFoundError` (404),
`IdempotencyError` (409), `ValidationError` (422, with `param`), `RateLimitError` (429, with `retryAfter`), `ApiError`, `ConnectionError`.
All carry `status`, `type`, `code`, `requestId` and `docUrl`. Retries (429, 5xx, network) only happen for GETs and for requests with an idempotency key.

## Webhooks

```ts
import { verify } from '@noburi/send/webhooks';

const event = await verify(
    rawBody,
    request.headers.get('x-pulsesend-signature'),
    process.env.NOBURI_SEND_WEBHOOK_SECRET!,
);
```

`verify` takes the raw body (string or bytes), throws `SignatureVerificationError`, and accepts 5 minutes of clock drift (`{ tolerance }`).

### Next.js

```ts
// app/api/noburi/route.ts
import { webhookHandler } from '@noburi/send/next';

export const POST = webhookHandler({
    // secret defaults to NOBURI_SEND_WEBHOOK_SECRET
    on: {
        'email.bounced': async (event) => {
            /* … */
        },
    },
});
```

Bad signature: 400. Your handler throws: 500, so the API retries.

## Development

```bash
pnpm install && pnpm test && pnpm run typecheck && pnpm run build
```

MIT.

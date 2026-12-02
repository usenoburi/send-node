/** Resource shapes returned by the API, in snake_case exactly as sent over the wire. */

export type EmailStatus =
    | 'scheduled'
    | 'queued'
    | 'sent'
    | 'delivered'
    | 'delivery_delayed'
    | 'bounced'
    | 'complained'
    | 'failed'
    | 'canceled';

export interface Email {
    object: 'email';
    id: string;
    from: string;
    to: string[];
    cc: string[] | null;
    bcc: string[] | null;
    subject: string;
    status: EmailStatus;
    [key: string]: unknown;
}

export interface SendEmailParams {
    /** Sender on a verified domain. Accepts `Name <address>`. */
    from?: string;
    to: string | string[];
    cc?: string[];
    bcc?: string[];
    reply_to?: string | null;
    subject?: string;
    html?: string | null;
    text?: string | null;
    tags?: string[];
    headers?: Record<string, string>;
    attachments?: unknown[];
    inline?: string[];
    store?: boolean;
    template?: string;
    data?: Record<string, unknown>;
    version?: number;
    /** ISO 8601 date: the email leaves within a minute of it. */
    scheduled_at?: string;
    track_opens?: boolean;
    track_clicks?: boolean;
}

export type UpdateEmailParams = Pick<SendEmailParams, 'scheduled_at'>;

export interface ListParams {
    limit?: number;
    cursor?: string;
}

export interface Domain {
    object: 'domain';
    id: string;
    name: string;
    status: string;
    region: string;
    records: unknown[];
    [key: string]: unknown;
}

export interface Template {
    object: 'template';
    id: string;
    name: string;
    slug: string;
    subject: string | null;
    html: string | null;
    text: string | null;
    variables: unknown;
    [key: string]: unknown;
}

export interface Webhook {
    object: 'webhook';
    id: string;
    url: string;
    events: string[];
    enabled: boolean;
    /** Only returned when the webhook is created or its secret rotated. */
    secret?: string;
    [key: string]: unknown;
}

export interface FileObject {
    object: 'file';
    id: string;
    filename: string;
    content_type: string;
    size: number;
    sha256: string;
    download_url: string;
    created_at: string;
}

export type WebhookEventType =
    | 'email.queued'
    | 'email.sent'
    | 'email.delivered'
    | 'email.delivery_delayed'
    | 'email.bounced'
    | 'email.complained'
    | 'email.opened'
    | 'email.clicked'
    | 'email.failed'
    | 'email.canceled'
    | 'webhook.test';

export interface WebhookEvent {
    type: WebhookEventType;
    [key: string]: unknown;
}

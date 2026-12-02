import { HttpClient } from './core/http.js';
import type { ClientOptions } from './core/http.js';
import { Emails } from './resources/emails.js';
import { Domains, Files, Templates, Webhooks } from './resources/crud.js';

/**
 * ```ts
 * const noburi = new NoburiSend(process.env.NOBURI_API_KEY);
 * await noburi.emails.send({ from: 'Acme <hello@acme.com>', to: 'jane@example.com', subject: 'Hi', html: '<p>Hi</p>' });
 * ```
 */
export class NoburiSend {
    readonly emails: Emails;
    readonly domains: Domains;
    readonly templates: Templates;
    readonly webhooks: Webhooks;
    readonly files: Files;

    constructor(apiKeyOrOptions?: string | ClientOptions) {
        const options =
            typeof apiKeyOrOptions === 'string'
                ? { apiKey: apiKeyOrOptions }
                : (apiKeyOrOptions ?? {});
        const http = new HttpClient(options);

        this.emails = new Emails(http);
        this.domains = new Domains(http);
        this.templates = new Templates(http);
        this.webhooks = new Webhooks(http);
        this.files = new Files(http);
    }
}

/** ADS /feedback/userfeedback – submit corrections and feedback. */
import { validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";

export interface FeedbackOptions {
  readonly name: string;
  readonly email: string;
  readonly subject: string;
  readonly body: string;
  readonly origin?: string;
  readonly bibcode?: string;
}

export class FeedbackService {
  constructor(private readonly http: HttpClient) {}

  submit(opts: FeedbackOptions): Promise<Record<string, unknown>> {
    const missing: string[] = [];
    if (opts.name.length === 0) missing.push("name");
    if (opts.email.length === 0) missing.push("email");
    if (opts.subject.length === 0) missing.push("subject");
    if (opts.body.length === 0) missing.push("body");
    if (missing.length > 0) {
      return Promise.reject(
        validationError(`Submit missing required fields: ${missing.join(", ")}`),
      );
    }
    const payload: Record<string, unknown> = {
      name: opts.name,
      email: opts.email,
      subject: opts.subject,
      body: opts.body,
      origin: opts.origin ?? "adsabs-client",
    };
    if (opts.bibcode !== undefined && opts.bibcode.length > 0) payload["bibcode"] = opts.bibcode;
    return this.http.postJson("/feedback/userfeedback", payload);
  }
}

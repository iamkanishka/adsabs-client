/** ADS token validation and rate-limit status. */

import type { HttpClient } from "../http/client.js";
import type { RateLimitInfo } from "../http/ratelimit.js";
import type { RateLimitTracker } from "../http/ratelimit.js";

export interface AccountStatus {
  readonly authenticated: boolean;
  readonly rateLimit: RateLimitInfo;
}

export class AccountsService {
  constructor(
    private readonly http: HttpClient,
    private readonly tracker: RateLimitTracker,
  ) {}

  async check(): Promise<AccountStatus> {
    const r = await this.http.do("GET", "/search/query", {
      params: { q: "*:*", rows: 0, fl: "id" },
    });
    return { authenticated: true, rateLimit: r.rateLimit };
  }

  async validateToken(): Promise<void> {
    await this.check();
  }

  rateLimitStatus(): RateLimitInfo {
    return this.tracker.status();
  }
}

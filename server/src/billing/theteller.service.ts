import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { interpretStatus, TellerStatus } from './theteller';

// theTeller (PaySwitch) Standard Checkout: we call /initiate, send the customer to the hosted
// payment page (card or mobile money), and theTeller sends them back to our redirect URL. That
// redirect can be forged, so the result is always confirmed with the status API before credits
// are given. Docs: https://theteller.net/documentation
const HOSTS = {
  test: {
    checkout: 'https://checkout-test.theteller.net',
    api: 'https://test.theteller.net',
  },
  live: {
    checkout: 'https://checkout.theteller.net',
    api: 'https://prod.theteller.net',
  },
};

@Injectable()
export class TheTellerService {
  private readonly logger = new Logger(TheTellerService.name);

  constructor(private readonly config: ConfigService) {}

  private get merchantId() {
    return this.config.get<string>('THETELLER_MERCHANT_ID') ?? '';
  }
  private get apiUser() {
    return this.config.get<string>('THETELLER_API_USER') ?? '';
  }
  private get apiKey() {
    return this.config.get<string>('THETELLER_API_KEY') ?? '';
  }
  private get hosts() {
    const base = this.mode === 'live' ? HOSTS.live : HOSTS.test;
    // Overrides exist so tests can point at a stand-in server; leave them unset in production.
    return {
      checkout:
        this.config.get<string>('THETELLER_CHECKOUT_URL') || base.checkout,
      api: this.config.get<string>('THETELLER_API_URL') || base.api,
    };
  }
  get mode(): 'test' | 'live' {
    return this.config.get<string>('THETELLER_MODE') === 'live'
      ? 'live'
      : 'test';
  }

  /** Where theTeller sends the customer back to: this server, so credits are given by us. */
  get returnUrl() {
    const base =
      this.config.get<string>('PUBLIC_BASE_URL') ?? 'http://localhost:3001';
    return `${base.replace(/\/+$/, '')}/billing/return`;
  }

  get configured() {
    return !!(this.merchantId && this.apiUser && this.apiKey);
  }

  async initiate(args: {
    transactionId: string;
    amount: string;
    description: string;
    email: string;
  }): Promise<{ token: string; checkoutUrl: string }> {
    const res = await this.post(`${this.hosts.checkout}/initiate`, {
      merchant_id: this.merchantId,
      transaction_id: args.transactionId,
      desc: args.description,
      amount: args.amount,
      redirect_url: this.returnUrl,
      email: args.email,
    });
    const body = res as {
      status?: string;
      token?: string;
      checkout_url?: string;
    };
    if (String(body.status).toLowerCase() !== 'success' || !body.checkout_url) {
      this.logger.warn(
        `theTeller refused the checkout: ${JSON.stringify(res)}`,
      );
      throw new BadGatewayException(
        'The payment provider refused the request.',
      );
    }
    return { token: body.token ?? '', checkoutUrl: body.checkout_url };
  }

  /** Ask theTeller what became of a transaction. A lookup failure leaves it pending. */
  async status(transactionId: string): Promise<TellerStatus> {
    try {
      const res = await fetch(
        `${this.hosts.api}/v1.1/users/transactions/${encodeURIComponent(transactionId)}/status`,
        {
          headers: {
            'Content-Type': 'application/json',
            'Merchant-Id': this.merchantId,
            'Cache-Control': 'no-cache',
          },
          signal: AbortSignal.timeout(15_000),
        },
      );
      const body: unknown = await res.json().catch(() => ({}));
      return interpretStatus(body);
    } catch (e) {
      this.logger.warn(
        `Status check failed for ${transactionId}: ${String(e)}`,
      );
      return { outcome: 'PENDING', code: '', reason: '', amount: null };
    }
  }

  private async post(url: string, body: unknown): Promise<unknown> {
    const auth = Buffer.from(`${this.apiUser}:${this.apiKey}`).toString(
      'base64',
    );
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
      return await res.json();
    } catch (e) {
      this.logger.warn(`theTeller request failed: ${String(e)}`);
      throw new BadGatewayException('Could not reach the payment provider.');
    }
  }
}

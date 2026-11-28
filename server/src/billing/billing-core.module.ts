import { Module } from '@nestjs/common';
import { SettingsService } from '../usage/settings.service';
import { CreditsService } from './credits.service';
import { PricingService } from './pricing.service';

/** Settings, model prices and credit balances: what usage tracking needs to bill a request.
 *  Kept apart from the payment code so tracking can depend on it without a cycle. */
@Module({
  providers: [SettingsService, PricingService, CreditsService],
  exports: [SettingsService, PricingService, CreditsService],
})
export class BillingCoreModule {}

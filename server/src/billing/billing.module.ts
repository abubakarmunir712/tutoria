import { Module } from '@nestjs/common';
import { BillingAdminService } from './billing-admin.service';
import { BillingCoreModule } from './billing-core.module';
import {
  BillingController,
  BillingReturnController,
} from './billing.controller';
import { RedeemService } from './redeem.service';
import { BillingService } from './billing.service';
import { TheTellerService } from './theteller.service';

@Module({
  imports: [BillingCoreModule],
  controllers: [BillingController, BillingReturnController],
  providers: [
    BillingService,
    BillingAdminService,
    TheTellerService,
    RedeemService,
  ],
  exports: [
    BillingService,
    BillingAdminService,
    RedeemService,
    BillingCoreModule,
  ],
})
export class BillingModule {}

import { Module } from '@nestjs/common';
import { BillingAdminService } from './billing-admin.service';
import { BillingCoreModule } from './billing-core.module';
import {
  BillingController,
  BillingReturnController,
} from './billing.controller';
import { BillingService } from './billing.service';
import { TheTellerService } from './theteller.service';

@Module({
  imports: [BillingCoreModule],
  controllers: [BillingController, BillingReturnController],
  providers: [BillingService, BillingAdminService, TheTellerService],
  exports: [BillingService, BillingAdminService, BillingCoreModule],
})
export class BillingModule {}

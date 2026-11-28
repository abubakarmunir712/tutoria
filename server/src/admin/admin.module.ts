import { Module } from '@nestjs/common';
import { TrackingModule } from '../tracking/tracking.module';
import { BillingModule } from '../billing/billing.module';
import { AdminBillingController } from './admin-billing.controller';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';

@Module({
  imports: [TrackingModule, BillingModule],
  controllers: [AdminController, AdminBillingController],
  providers: [AdminService, AdminGuard],
})
export class AdminModule {}

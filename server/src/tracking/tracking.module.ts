import { Module } from '@nestjs/common';
import { ProgressController } from '../progress/progress.controller';
import { ProgressService } from '../progress/progress.service';
import { BillingCoreModule } from '../billing/billing-core.module';
import { UsageService } from '../usage/usage.service';

/** What the tutor remembers about each learner (XP, streaks, badges) and about each AI call
 *  (cost, rate limits). Used by chat to record activity and by admin to report on it. */
@Module({
  imports: [BillingCoreModule],
  controllers: [ProgressController],
  providers: [ProgressService, UsageService],
  exports: [ProgressService, UsageService, BillingCoreModule],
})
export class TrackingModule {}

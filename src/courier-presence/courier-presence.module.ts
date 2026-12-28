import { Module } from '@nestjs/common';
import { CourierRewardModule } from '../courier-reward/courier-reward.module';
import { CourierTrackingModule } from '../courier-tracking/courier-tracking.module';
import { CourierPresenceController } from './courier-presence.controller';
import { CourierPresenceService } from './courier-presence.service';

@Module({
  imports: [CourierTrackingModule, CourierRewardModule],
  controllers: [CourierPresenceController],
  providers: [CourierPresenceService],
  exports: [CourierPresenceService],
})
export class CourierPresenceModule {}

import { Module } from '@nestjs/common';
import { CourierPresenceController } from './courier-presence.controller';
import { CourierPresenceService } from './courier-presence.service';

@Module({
  controllers: [CourierPresenceController],
  providers: [CourierPresenceService],
  exports: [CourierPresenceService],
})
export class CourierPresenceModule {}

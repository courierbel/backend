import { Module } from '@nestjs/common';
import { CourierTrackingController } from './courier-tracking.controller';
import { CourierTrackingService } from './courier-tracking.service';

@Module({
  controllers: [CourierTrackingController],
  providers: [CourierTrackingService],
  exports: [CourierTrackingService],
})
export class CourierTrackingModule {}

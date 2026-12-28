import { Module } from '@nestjs/common';
import { CourierRewardModule } from '../courier-reward/courier-reward.module';
import { CourierTrackingModule } from '../courier-tracking/courier-tracking.module';
import { TariffsModule } from '../tariffs/tariffs.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { RouteDistanceService } from './distance/route-distance.service';
import { DraftRoutesController } from './draft/draft-routes.controller';
import { DraftRoutesService } from './draft/draft-routes.service';
import { RoutesController } from './routes.controller';
import { RoutesService } from './routes.service';

@Module({
  imports: [
    TariffsModule,
    CourierTrackingModule,
    CourierRewardModule,
    TransactionsModule,
  ],
  controllers: [DraftRoutesController, RoutesController],
  providers: [RoutesService, DraftRoutesService, RouteDistanceService],
  exports: [RoutesService, RouteDistanceService],
})
export class RoutesModule {}

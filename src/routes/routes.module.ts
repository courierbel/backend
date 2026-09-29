import { Module } from '@nestjs/common';
import { TariffsModule } from '../tariffs/tariffs.module';
import { RouteDistanceService } from './distance/route-distance.service';
import { DraftRoutesService } from './draft/draft-routes.service';
import { RoutesController } from './routes.controller';
import { RoutesService } from './routes.service';

@Module({
  imports: [TariffsModule],
  controllers: [RoutesController],
  providers: [RoutesService, DraftRoutesService, RouteDistanceService],
  exports: [RoutesService, RouteDistanceService],
})
export class RoutesModule {}

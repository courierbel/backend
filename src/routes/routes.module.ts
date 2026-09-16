import { Module } from '@nestjs/common';
import { TariffsModule } from '../tariffs/tariffs.module';
import { RouteDistanceService } from './route-distance.service';
import { RoutesController } from './routes.controller';
import { RoutesService } from './routes.service';

@Module({
  imports: [TariffsModule],
  controllers: [RoutesController],
  providers: [RoutesService, RouteDistanceService],
  exports: [RoutesService, RouteDistanceService],
})
export class RoutesModule {}

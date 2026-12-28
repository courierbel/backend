import { Module } from '@nestjs/common';
import { TransactionsModule } from '../transactions/transactions.module';
import { CourierRewardService } from './courier-reward.service';

@Module({
  imports: [TransactionsModule],
  providers: [CourierRewardService],
  exports: [CourierRewardService],
})
export class CourierRewardModule {}

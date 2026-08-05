import { Module } from '@nestjs/common';
import { CustomerController } from './customer.controller';
import { LegalDataService } from './legal-data.service';
import { SenderDataService } from './sender-data.service';

@Module({
  controllers: [CustomerController],
  providers: [SenderDataService, LegalDataService],
  exports: [SenderDataService, LegalDataService],
})
export class CustomerModule {}

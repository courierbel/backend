import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { ZodValidationPipe } from 'nestjs-zod';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { appConfigSchema } from './config/app-config.schema';
import { CourierPresenceModule } from './courier-presence/courier-presence.module';
import { CourierRewardModule } from './courier-reward/courier-reward.module';
import { CourierTrackingModule } from './courier-tracking/courier-tracking.module';
import { CustomerModule } from './customer/customer.module';
import { PrismaModule } from './prisma/prisma.module';
import { RoutesModule } from './routes/routes.module';
import { TariffsModule } from './tariffs/tariffs.module';
import { TransactionsModule } from './transactions/transactions.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config: Record<string, unknown>) => {
        const parsed = appConfigSchema.safeParse(config);
        if (!parsed.success) {
          throw new Error(`Config validation error: ${parsed.error.message}`);
        }
        return parsed.data;
      },
    }),
    PrismaModule,
    UsersModule,
    AuthModule,
    CourierPresenceModule,
    CourierRewardModule,
    CourierTrackingModule,
    CustomerModule,
    RoutesModule,
    TariffsModule,
    TransactionsModule,
  ],

  controllers: [AppController],
  providers: [
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
  ],
})
export class AppModule {}

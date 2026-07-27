import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { AppConfig } from '../config/app-config.schema';
import { buildDatabaseUrl } from '../config/database-url';
import { PrismaClient } from '../generated/prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService<AppConfig, true>) {
    const connectionString = buildDatabaseUrl({
      DATABASE_URL: config.get('DATABASE_URL', { infer: true }),
      POSTGRES_USER: config.get('POSTGRES_USER', { infer: true }),
      POSTGRES_PASSWORD: config.get('POSTGRES_PASSWORD', { infer: true }),
      POSTGRES_DB: config.get('POSTGRES_DB', { infer: true }),
      DB_HOST: config.get('DB_HOST', { infer: true }),
      DB_PORT: config.get('DB_PORT', { infer: true }),
    });

    super({
      adapter: new PrismaPg({ connectionString }),
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

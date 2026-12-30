import { z } from 'zod';

export const appConfigSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().default(3000),

  POSTGRES_USER: z.string(),
  POSTGRES_PASSWORD: z.string(),
  POSTGRES_DB: z.string(),
  DB_HOST: z.string(),
  DB_PORT: z.coerce.number().default(5432),
  /** Optional override; otherwise built from POSTGRES_* / DB_* vars. */
  DATABASE_URL: z.string().url().optional(),
  DB_URL_SUPABASE: z.string().optional(),
  DB_HOST_SUPABASE: z.string().optional(),
  DB_PORT_SUPABASE: z.coerce.number().optional(),
  DB_DATABASE_SUPABASE: z.string().optional(),
  DB_USER_SUPABASE: z.string().optional(),

  REDIS_HOST: z.string(),
  REDIS_PORT: z.coerce.number().default(6379),

  EMAIL_HOST: z.string(),
  EMAIL_PORT: z.coerce.number(),
  EMAIL_SECURE: z.coerce.boolean(),
  EMAIL_AUTH_USER: z.string(),
  EMAIL_AUTH_PASSWORD: z.string(),
  EMAIL_DEFAULT_FROM: z.string(),

  JWT_SECRET: z.string(),
  JWT_EXPIRES_IN: z.string(),
  REFRESH_TOKEN_SECRET: z.string(),
  REFRESH_TOKEN_EXPIRES_IN: z.string(),

  S3_STORAGE_ACCESS_KEY_ID: z.string(),
  S3_STORAGE_SECRET_ACCESS_KEY: z.string(),
  S3_STORAGE_REGION: z.string(),
  S3_STORAGE_BUCKET: z.string(),
  S3_STORAGE_ENDPOINT: z.string(),

  ADMIN_EMAIL: z.string(),

  SMS_API_ENDPOINT: z.string(),
  SMS_API_KEY: z.string(),
  SMS_API_ALPHA_NAME_ID: z.string(),

  MASTER_VERIFICATION_CODE: z.string(),

  AVAILABLE_OVERDRAFT_DEFAULT: z.coerce.number(),
  LEGAL_ENTITY_CUSTOMER_AVAILABLE_OVERDRAFT_DEFAULT: z.coerce.number(),
  ENCRYPTION_KEY: z.string(),

  BOT_API_KEY: z.string(),
  GROUP_CHAT_ID: z.string(),

  WEBPAY_API_URL: z.string().url().optional(),
  WEBPAY_STORE_ID: z.coerce.number().int().min(1).optional(),
  WEBPAY_SECRET_KEY: z.string().optional(),
  WEBPAY_TEST: z.coerce.number().int().min(0).max(1).default(1),
  WEBPAY_STORE_NAME: z.string().optional(),
  WEBPAY_RETURN_URL: z.string().url().optional(),
  WEBPAY_CANCEL_RETURN_URL: z.string().url().optional(),
  WEBPAY_NOTIFY_URL: z.string().url().optional(),
  WEBPAY_LANGUAGE_ID: z.enum(['russian', 'english']).optional(),
  WEBPAY_CURRENCY: z.enum(['BYN', 'USD', 'EUR', 'RUB']).optional(),
});

export type AppConfig = z.infer<typeof appConfigSchema>;

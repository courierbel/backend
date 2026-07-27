import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { buildDatabaseUrl } from './src/config/database-url';

function resolveDatasourceUrl(): string {
  try {
    return buildDatabaseUrl(process.env);
  } catch {
    // `prisma generate` does not need a live database connection.
    return 'postgresql://postgres:postgres@localhost:5432/postgres?schema=public';
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: resolveDatasourceUrl(),
  },
});

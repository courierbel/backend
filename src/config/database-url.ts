type DatabaseEnv = {
  DATABASE_URL?: string;
  POSTGRES_USER?: string;
  POSTGRES_PASSWORD?: string;
  POSTGRES_DB?: string;
  DB_HOST?: string;
  DB_PORT?: string | number;
};

export function buildDatabaseUrl(env: DatabaseEnv): string {
  if (env.DATABASE_URL) {
    return env.DATABASE_URL;
  }

  const user = env.POSTGRES_USER;
  const password = env.POSTGRES_PASSWORD;
  const host = env.DB_HOST;
  const port = env.DB_PORT ?? 5432;
  const database = env.POSTGRES_DB;

  const hostName = host?.split('.')[1];

  if (!user || password === undefined || !host || !database) {
    throw new Error(
      'Database connection is not configured. Set DATABASE_URL or POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, and DB_HOST.',
    );
  }

  //return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(database)}?schema=public`;

  return `postgresql://${encodeURIComponent(user)}.${hostName}:${encodeURIComponent(password)}@aws-0-eu-west-1.pooler.supabase.com:${port}/postgres`;
}

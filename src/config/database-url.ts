type DatabaseEnv = {
  DATABASE_URL?: string;
  POSTGRES_USER?: string;
  POSTGRES_PASSWORD?: string;
  POSTGRES_DB?: string;
  DB_HOST?: string;
  DB_PORT?: string | number;
  DB_URL_SUPABASE?: string;
  DB_HOST_SUPABASE?: string;
  DB_PORT_SUPABASE?: string | number;
  DB_DATABASE_SUPABASE?: string;
  DB_USER_SUPABASE?: string;
};

function encodePassword(password: string): string {
  return encodeURIComponent(password);
}

function applyPasswordPlaceholder(url: string, password: string): string {
  return url.replaceAll('[PASSWORD]', encodePassword(password));
}

function buildSupabaseUrlFromParts(env: DatabaseEnv): string | undefined {
  const user = env.DB_USER_SUPABASE;
  const password = env.POSTGRES_PASSWORD;
  const host = env.DB_HOST_SUPABASE;
  const port = env.DB_PORT_SUPABASE ?? 6543;
  const database = env.DB_DATABASE_SUPABASE ?? 'postgres';

  if (!user || password === undefined || !host) {
    return undefined;
  }

  return `postgresql://${encodeURIComponent(user)}:${encodePassword(password)}@${host}:${port}/${database}`;
}

export function buildDatabaseUrl(env: DatabaseEnv): string {
  if (env.DB_URL_SUPABASE) {
    if (env.POSTGRES_PASSWORD === undefined) {
      throw new Error(
        'Database connection is not configured. Set POSTGRES_PASSWORD to replace [PASSWORD] in DB_URL_SUPABASE.',
      );
    }

    return applyPasswordPlaceholder(env.DB_URL_SUPABASE, env.POSTGRES_PASSWORD);
  }

  const supabaseUrl = buildSupabaseUrlFromParts(env);
  if (supabaseUrl) {
    return supabaseUrl;
  }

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

  return `postgresql://${encodeURIComponent(user)}.${hostName}:${encodePassword(password)}@aws-0-eu-west-1.pooler.supabase.com:${port}/postgres`;
}

export type DataEnvironment = 'LOCAL_TEST' | 'STAGING' | 'PRODUCTION';

export class DataEnvironmentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DataEnvironmentError';
  }
}

const KNOWN_LOCAL_HOSTS = ['127.0.0.1', 'localhost', '54329'];
const PRODUCTION_SUPABASE_PROJECT_REF = 'fqkgvdiaknljszwhzorr';

export function isApprovedProductionUrl(url: string | undefined): boolean {
  if (!url) return false;
  return url.toLowerCase().includes(`${PRODUCTION_SUPABASE_PROJECT_REF}.supabase.co`);
}

export function isApprovedStagingUrl(url: string | undefined): boolean {
  if (!url) return false;
  const stagingRef = process.env.STAGING_SUPABASE_PROJECT_REF?.trim().toLowerCase();
  if (stagingRef) {
    return url.toLowerCase().includes(`${stagingRef}.supabase.co`) && !isApprovedProductionUrl(url);
  }
  return url.toLowerCase().includes('staging') && !isApprovedProductionUrl(url);
}

export function isLocalDatabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return KNOWN_LOCAL_HOSTS.some((h) => lower.includes(h));
}

export function getDataEnvironment(): DataEnvironment {
  const explicit = process.env.URGENT_TAXIS_DATA_ENV?.trim().toUpperCase();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';

  if (explicit) {
    if (explicit !== 'LOCAL_TEST' && explicit !== 'STAGING' && explicit !== 'PRODUCTION') {
      throw new DataEnvironmentError(`Invalid URGENT_TAXIS_DATA_ENV: ${explicit}`);
    }
    if (explicit === 'LOCAL_TEST' && supabaseUrl && !isLocalDatabaseUrl(supabaseUrl)) {
      throw new DataEnvironmentError(
        'SAFETY BLOCK: URGENT_TAXIS_DATA_ENV=LOCAL_TEST cannot connect to a remote/production Supabase URL.'
      );
    }
    if (explicit === 'STAGING') {
      if (!supabaseUrl || isLocalDatabaseUrl(supabaseUrl) || isApprovedProductionUrl(supabaseUrl) || !isApprovedStagingUrl(supabaseUrl)) {
        throw new DataEnvironmentError(
          'SAFETY BLOCK: URGENT_TAXIS_DATA_ENV=STAGING must point to the approved staging Supabase project and never production.'
        );
      }
      return 'STAGING';
    }
    if (explicit === 'PRODUCTION' && (isLocalDatabaseUrl(supabaseUrl) || !isApprovedProductionUrl(supabaseUrl))) {
      throw new DataEnvironmentError(
        'SAFETY BLOCK: URGENT_TAXIS_DATA_ENV=PRODUCTION must point to the approved production Supabase project.'
      );
    }
    return explicit;
  }

  if (isLocalDatabaseUrl(supabaseUrl)) return 'LOCAL_TEST';
  if (isApprovedStagingUrl(supabaseUrl)) return 'STAGING';
  if (isApprovedProductionUrl(supabaseUrl)) return 'PRODUCTION';
  throw new DataEnvironmentError('SAFETY BLOCK: Ambiguous Supabase URL — cannot determine DataEnvironment.');
}

export function assertEnvironmentWriteAllowed(): DataEnvironment {
  return getDataEnvironment();
}

export function assertTestWriteAllowed(operationName: string): DataEnvironment {
  const env = getDataEnvironment();
  if (env === 'PRODUCTION') {
    throw new DataEnvironmentError(
      `SAFETY BLOCK: "${operationName}" is a test/seed operation and is strictly forbidden in PRODUCTION.`
    );
  }
  return env;
}

export function verifyDeploymentSafety(): {
  ok: boolean;
  environment: DataEnvironment;
  checks: Array<{ name: string; passed: boolean; detail: string }>;
} {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const environment = getDataEnvironment();
  const checks = [
    {
      name: 'Production database matches approved allowlist',
      passed: isApprovedProductionUrl(supabaseUrl) && !isLocalDatabaseUrl(supabaseUrl),
      detail: isApprovedProductionUrl(supabaseUrl)
        ? `Approved production project (${PRODUCTION_SUPABASE_PROJECT_REF})`
        : 'URL does not match approved production project allowlist',
    },
    {
      name: 'Environment is not LOCAL_TEST',
      passed: environment !== 'LOCAL_TEST',
      detail: `Resolved environment: ${environment}`,
    },
    {
      name: 'Test seed flag disabled',
      passed: process.env.ALLOW_TEST_SEED !== 'true',
      detail: process.env.ALLOW_TEST_SEED === 'true' ? 'ALLOW_TEST_SEED=true' : 'ALLOW_TEST_SEED is not enabled',
    },
  ];
  return {
    ok: checks.every((c) => c.passed),
    environment,
    checks,
  };
}

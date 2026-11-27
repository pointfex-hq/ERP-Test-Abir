export interface EnvConfig {
  nodeEnv: string;
  port: number;
  corsOrigin: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  seedCeoEmail: string;
}

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const requiredVars = ['DATABASE_URL', 'JWT_SECRET'];
  for (const key of requiredVars) {
    const val = config[key];
    if (typeof val !== 'string' || val.trim().length === 0) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }
  return config;
}

export function getEnvConfig(): EnvConfig {
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT) || 3000,
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    jwtSecret: process.env.JWT_SECRET as string,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
    seedCeoEmail: (process.env.SEED_CEO_EMAIL || '').trim().toLowerCase(),
  };
}

import { createNestApp } from './app-bootstrap';
import { getEnvConfig } from './config/env.config';

async function bootstrap() {
  const app = await createNestApp();
  const env = getEnvConfig();

  await app.listen(env.port);
  console.log(`Pointfex ERP Backend running on http://localhost:${env.port}/api`);
}

bootstrap();

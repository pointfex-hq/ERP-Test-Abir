import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Express, Request, Response } from 'express';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { getEnvConfig } from './config/env.config';

/**
 * Create and configure the NestJS application (CORS, global `/api` prefix, validation, health routes).
 */
export async function createNestApp(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule);
  const env = getEnvConfig();

  app.setGlobalPrefix('api');

  const allowedOrigins = env.corsOrigin
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new GlobalExceptionFilter());

  const httpAdapter = app.getHttpAdapter().getInstance() as Express;
  const healthHandler = (_req: Request, res: Response): void => {
    res.status(200).json({ status: 'ok', service: 'pointfex-erp-backend' });
  };
  httpAdapter.get('/', healthHandler);
  httpAdapter.get('/api/health', healthHandler);

  return app;
}

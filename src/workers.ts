import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { handleAsNodeRequest } from 'cloudflare:node';
import { AppModule } from './app.module.js';
import {
  withWorkerDatabase,
} from './database/database.service.js';

interface WorkerEnv {
  HYPERDRIVE: {
    connectionString: string;
  };
}

let initialization: Promise<void> | undefined;

async function initializeNest(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: [
      'https://oikonomos-frontend.pages.dev',
      'https://oikonomos.nicode.my.id',
    ],
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  await app.listen(3000);
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
  ): Promise<Response> {
    return withWorkerDatabase(
      env.HYPERDRIVE.connectionString,
      async () => {
        initialization ??= initializeNest();

        await initialization;

        return handleAsNodeRequest(3000, request);
      },
    );
  },
};
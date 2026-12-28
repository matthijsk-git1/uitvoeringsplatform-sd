import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { pasInstellingenToe } from './app-instellingen.js';
import { NestLog } from './log/nest-log.js';

const host = process.env['HOST'] ?? '127.0.0.1';
const poort = Number(process.env['PORT'] ?? 3000);

const app = await NestFactory.create(AppModule, { logger: new NestLog() });
pasInstellingenToe(app);
app.enableShutdownHooks();
await app.listen(poort, host);

import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { pasInstellingenToe } from './app-instellingen.js';

const host = process.env['HOST'] ?? '127.0.0.1';
const poort = Number(process.env['PORT'] ?? 3000);

const app = await NestFactory.create(AppModule);
pasInstellingenToe(app);
app.enableShutdownHooks();
await app.listen(poort, host);

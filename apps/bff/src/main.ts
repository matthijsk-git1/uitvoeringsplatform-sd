import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { pasInstellingenToe } from './app-instellingen.js';
import { leesConfiguratie } from './configuratie.js';
import { NestLog } from './log/nest-log.js';

const host = process.env['HOST'] ?? '127.0.0.1';
const poort = Number(process.env['BFF_PORT'] ?? 3001);

const configuratie = leesConfiguratie(process.env);
const app = await NestFactory.create(AppModule.met(configuratie), { logger: new NestLog() });
pasInstellingenToe(app, configuratie);
app.enableShutdownHooks();
await app.listen(poort, host);

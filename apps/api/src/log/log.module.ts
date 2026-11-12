import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { OnverwachteFoutFilter } from './onverwachte-fout.filter.js';

// Elke onverwachte fout in de API komt met de gemeente in de log, zonder inhoud (ADR-0003, I7).
@Module({
  providers: [{ provide: APP_FILTER, useClass: OnverwachteFoutFilter }],
})
export class LogModule {}

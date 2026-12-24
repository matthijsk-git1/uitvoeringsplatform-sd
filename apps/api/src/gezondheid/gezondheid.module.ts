import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { BeschikbaarGuard } from './beschikbaar.guard.js';
import { GereedheidController } from './gereedheid.controller.js';
import { GezondheidController } from './gezondheid.controller.js';

// `AuthenticatieModule` staat in de app vóór deze module: haar guards (401, 403) draaien eerst.
@Module({
  controllers: [GezondheidController, GereedheidController],
  providers: [{ provide: APP_GUARD, useClass: BeschikbaarGuard }],
})
export class GezondheidModule {}

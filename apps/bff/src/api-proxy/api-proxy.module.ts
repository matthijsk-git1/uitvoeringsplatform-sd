import { type DynamicModule, Module } from '@nestjs/common';
import { type Afhankelijkheden, gedeeldeProviders } from '../auth/auth.module.js';
import type { Configuratie } from '../configuratie.js';
import { ApiProxyController } from './api-proxy.controller.js';

@Module({})
export class ApiProxyModule {
  static met(configuratie: Configuratie, a: Afhankelijkheden): DynamicModule {
    return { module: ApiProxyModule, controllers: [ApiProxyController], providers: gedeeldeProviders(configuratie, a) };
  }
}

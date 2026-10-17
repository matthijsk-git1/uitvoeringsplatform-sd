import { type DynamicModule, Module } from '@nestjs/common';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';
import { GemeentenController } from './gemeenten.controller.js';

@Module({})
export class GemeentenModule {
  static met(configuratie: Configuratie): DynamicModule {
    return {
      module: GemeentenModule,
      controllers: [GemeentenController],
      providers: [{ provide: CONFIGURATIE, useValue: configuratie }],
    };
  }
}

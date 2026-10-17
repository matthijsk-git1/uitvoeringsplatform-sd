import { type DynamicModule, Module } from '@nestjs/common';
import type { Configuratie } from './configuratie.js';
import { GemeentenModule } from './gemeenten/gemeenten.module.js';
import { GezondheidModule } from './gezondheid/gezondheid.module.js';

@Module({})
export class AppModule {
  static met(configuratie: Configuratie): DynamicModule {
    return { module: AppModule, imports: [GezondheidModule, GemeentenModule.met(configuratie)] };
  }
}

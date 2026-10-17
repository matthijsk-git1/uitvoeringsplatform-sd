import { type DynamicModule, Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import type { Configuratie } from './configuratie.js';
import { GemeentenModule } from './gemeenten/gemeenten.module.js';
import { GezondheidModule } from './gezondheid/gezondheid.module.js';

@Module({})
export class AppModule {
  static met(configuratie: Configuratie): DynamicModule {
    return { module: AppModule, imports: [GezondheidModule, GemeentenModule.met(configuratie), AuthModule.met(configuratie)] };
  }
}

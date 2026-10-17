import { type DynamicModule, Module } from '@nestjs/common';
import { ApiProxyModule } from './api-proxy/api-proxy.module.js';
import { type Afhankelijkheden, AuthModule, afhankelijkheden } from './auth/auth.module.js';
import type { Configuratie } from './configuratie.js';
import { GemeentenModule } from './gemeenten/gemeenten.module.js';
import { GezondheidModule } from './gezondheid/gezondheid.module.js';

@Module({})
export class AppModule {
  /** Tests kunnen adapters vervangen; de bedrading blijft die van productie. */
  static met(configuratie: Configuratie, vervangingen: Partial<Afhankelijkheden> = {}): DynamicModule {
    // Eén set afhankelijkheden: auth en de proxy delen dezelfde sessieopslag.
    const a = afhankelijkheden(configuratie, vervangingen);
    return {
      module: AppModule,
      imports: [
        GezondheidModule,
        GemeentenModule.met(configuratie),
        AuthModule.met(configuratie, a),
        ApiProxyModule.met(configuratie, a),
      ],
    };
  }
}

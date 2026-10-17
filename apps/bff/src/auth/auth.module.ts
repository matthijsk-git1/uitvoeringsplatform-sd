import { type DynamicModule, Module } from '@nestjs/common';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';
import { InMemorySessieOpslag, type SessieOpslag } from '../sessie/sessie-opslag.js';
import { ApiClient } from './api-client.js';
import { AuthController } from './auth.controller.js';
import { OidcAanbieder } from './oidc-aanbieder.js';
import { AANBIEDER, API, type Api, type Identiteitsaanbieder, KLOK, OPSLAG } from './poorten.js';

export interface Vervangingen {
  readonly aanbieder?: Identiteitsaanbieder;
  readonly api?: Api;
  readonly opslag?: SessieOpslag;
  readonly klok?: () => number;
}

@Module({})
export class AuthModule {
  /** Zonder vervangingen de echte adapters; tests geven nepversies mee. */
  static met(configuratie: Configuratie, vervangingen: Vervangingen = {}): DynamicModule {
    const klok = vervangingen.klok ?? (() => Date.now());
    return {
      module: AuthModule,
      controllers: [AuthController],
      providers: [
        { provide: CONFIGURATIE, useValue: configuratie },
        { provide: KLOK, useValue: klok },
        { provide: AANBIEDER, useValue: vervangingen.aanbieder ?? new OidcAanbieder(configuratie, klok) },
        { provide: API, useValue: vervangingen.api ?? new ApiClient(configuratie.apiUrl) },
        { provide: OPSLAG, useValue: vervangingen.opslag ?? new InMemorySessieOpslag(klok) },
      ],
    };
  }
}

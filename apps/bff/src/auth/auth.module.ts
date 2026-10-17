import { type DynamicModule, Module } from '@nestjs/common';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';
import { InMemorySessieOpslag, type SessieOpslag } from '../sessie/sessie-opslag.js';
import { SessieService } from '../sessie/sessie.service.js';
import { ApiClient } from './api-client.js';
import { AuthController } from './auth.controller.js';
import { OidcAanbieder } from './oidc-aanbieder.js';
import { AANBIEDER, API, type Api, type Identiteitsaanbieder, OPSLAG, SESSIES } from './poorten.js';

/** Wat de BFF-modules delen. Eén set per BFF: anders kent de proxy de sessies van auth niet. */
export interface Afhankelijkheden {
  readonly aanbieder: Identiteitsaanbieder;
  readonly api: Api;
  readonly opslag: SessieOpslag;
  readonly klok: () => number;
}

/** De echte adapters, behalve wat tests vervangen. Eén keer aanroepen per BFF. */
export function afhankelijkheden(
  configuratie: Configuratie,
  vervangingen: Partial<Afhankelijkheden> = {},
): Afhankelijkheden {
  const klok = vervangingen.klok ?? (() => Date.now());
  return {
    klok,
    aanbieder: vervangingen.aanbieder ?? new OidcAanbieder(configuratie, klok),
    api: vervangingen.api ?? new ApiClient(configuratie.apiUrl),
    opslag: vervangingen.opslag ?? new InMemorySessieOpslag(klok),
  };
}

/** Providers die auth en de proxy allebei nodig hebben. */
export function gedeeldeProviders(configuratie: Configuratie, a: Afhankelijkheden) {
  return [
    { provide: CONFIGURATIE, useValue: configuratie },
    { provide: AANBIEDER, useValue: a.aanbieder },
    { provide: API, useValue: a.api },
    { provide: OPSLAG, useValue: a.opslag },
    { provide: SESSIES, useValue: new SessieService(a.aanbieder, a.opslag, a.klok) },
  ];
}

@Module({})
export class AuthModule {
  static met(configuratie: Configuratie, a: Afhankelijkheden): DynamicModule {
    return { module: AuthModule, controllers: [AuthController], providers: gedeeldeProviders(configuratie, a) };
  }
}

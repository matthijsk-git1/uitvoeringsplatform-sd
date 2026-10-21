import { type DynamicModule, Module } from '@nestjs/common';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';
import { InMemorySessieOpslag, type SessieOpslag } from '../sessie/sessie-opslag.js';
import { SessieService } from '../sessie/sessie.service.js';
import { ApiClient } from './api-client.js';
import { AuthController } from './auth.controller.js';
import { OidcAanbieder } from './oidc-aanbieder.js';
import { AANBIEDER, API, type Api, type Identiteitsaanbieder, INLOGLIMIET, OPSLAG, SESSIES } from './poorten.js';
import { Snelheidslimiet } from './snelheidslimiet.js';

/** Hoe vaak één IP-adres per minuut een inlogpoging mag starten [P] (dreigingsmodel M4). */
export const INLOGGEN_PER_MINUUT = 20;

/** Wat de BFF-modules delen. Eén set per BFF: anders kent de proxy de sessies van auth niet. */
export interface Afhankelijkheden {
  readonly aanbieder: Identiteitsaanbieder;
  readonly api: Api;
  readonly opslag: SessieOpslag;
  readonly klok: () => number;
  /** Inlogpogingen per IP-adres (dreigingsmodel M4). */
  readonly inloglimiet: Snelheidslimiet;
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
    inloglimiet: vervangingen.inloglimiet ?? new Snelheidslimiet(klok, INLOGGEN_PER_MINUUT, 60_000),
  };
}

/** Providers die auth en de proxy allebei nodig hebben. */
export function gedeeldeProviders(configuratie: Configuratie, a: Afhankelijkheden) {
  return [
    { provide: CONFIGURATIE, useValue: configuratie },
    { provide: AANBIEDER, useValue: a.aanbieder },
    { provide: API, useValue: a.api },
    { provide: OPSLAG, useValue: a.opslag },
    { provide: SESSIES, useValue: new SessieService(a.aanbieder, a.opslag, a.klok, configuratie.cookies.sessie) },
  ];
}

@Module({})
export class AuthModule {
  static met(configuratie: Configuratie, a: Afhankelijkheden): DynamicModule {
    return {
      module: AuthModule,
      controllers: [AuthController],
      providers: [...gedeeldeProviders(configuratie, a), { provide: INLOGLIMIET, useValue: a.inloglimiet }],
    };
  }
}

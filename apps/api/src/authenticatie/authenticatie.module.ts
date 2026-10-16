import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { leesAuthenticatieConfiguratie } from './configuratie.js';
import { AuthenticatieGuard, RollenGuard } from './guards.js';
import { TokenControle } from './token-controle.js';

// Volgorde telt: eerst authenticatie (401), dan rollen (403).
@Module({
  providers: [
    {
      provide: TokenControle,
      useFactory: () => {
        const gemeenten = leesConfiguratie(process.env).gemeenten.map((g) => g.gemeente);
        return new TokenControle(leesAuthenticatieConfiguratie(process.env, gemeenten));
      },
    },
    { provide: APP_GUARD, useClass: AuthenticatieGuard },
    { provide: APP_GUARD, useClass: RollenGuard },
  ],
})
export class AuthenticatieModule {}

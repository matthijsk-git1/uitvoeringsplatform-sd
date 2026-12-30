import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { leesTeambeheerConfiguratie } from '../gemeente/configuratie.js';
import { databasesVanDeApi, type GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { BeheerOpslag } from './adapters/database/beheer-opslag.js';
import { BeheerController } from './adapters/http/beheer.controller.js';
import { BeleidController } from './adapters/http/beleid.controller.js';
import { GoedkeurenController } from './adapters/http/goedkeuren.controller.js';
import { AanbodBeheren } from './application/aanbod-beheren.js';
import { BeleidBeheren } from './application/beleid-beheren.js';
import { GebruikBeheren } from './application/gebruik-beheren.js';
import { InrichtingBekijken } from './application/inrichting-bekijken.js';
import { OndertekeningBeheren } from './application/ondertekening-beheren.js';
import { ControlesBeheren } from './application/controles-beheren.js';
import { WijkenBeheren } from './application/wijken-beheren.js';
import { SignaalgrenzenBeheren } from './application/signaalgrenzen-beheren.js';
import { TeamsBeheren } from './application/teams-beheren.js';
import { VerdeelregelBeheren } from './application/verdeelregel-beheren.js';
import { VoorstellenGoedkeuren } from './application/voorstellen-goedkeuren.js';

/** De verbindingen als teambeheer_<gemeente> (migratie 0027); alleen voor de beheerroutes (ADR-0035). */
export const TEAMBEHEER_DATABASES = Symbol('TEAMBEHEER_DATABASES');

// Beheer van teams en medewerkers (R-023, ADR-0035) en van de inrichting (R-050 en R-074 t/m R-080 en R-087, ADR-0052). Een eigen verbinding per gemeente met een eigen rol: de app-rol
// blijft teams alleen lezen (T1 en T5 in verdelen.md).
@Module({
  controllers: [BeheerController, BeleidController, GoedkeurenController],
  providers: [
    {
      provide: TEAMBEHEER_DATABASES,
      useFactory: () => databasesVanDeApi(leesTeambeheerConfiguratie(process.env)),
    },
    {
      provide: TeamsBeheren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) => new TeamsBeheren(new BeheerOpslag(databases), () => randomUUID()),
    },
    {
      provide: InrichtingBekijken,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) =>
        new InrichtingBekijken(new BeheerOpslag(databases), () => new Date().toISOString()),
    },
    {
      provide: OndertekeningBeheren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) =>
        new OndertekeningBeheren(new BeheerOpslag(databases), () => new Date().toISOString()),
    },
    {
      provide: VerdeelregelBeheren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) =>
        new VerdeelregelBeheren(new BeheerOpslag(databases), () => new Date().toISOString()),
    },
    {
      provide: WijkenBeheren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) =>
        new WijkenBeheren(new BeheerOpslag(databases), () => new Date().toISOString()),
    },
    {
      provide: SignaalgrenzenBeheren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) =>
        new SignaalgrenzenBeheren(new BeheerOpslag(databases), () => new Date().toISOString()),
    },
    {
      provide: ControlesBeheren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) =>
        new ControlesBeheren(new BeheerOpslag(databases), () => new Date().toISOString()),
    },
    {
      provide: BeleidBeheren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) =>
        new BeleidBeheren(new BeheerOpslag(databases), () => new Date().toISOString()),
    },
    {
      provide: VoorstellenGoedkeuren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) =>
        new VoorstellenGoedkeuren(new BeheerOpslag(databases), () => new Date().toISOString()),
    },
    {
      provide: GebruikBeheren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) => new GebruikBeheren(new BeheerOpslag(databases)),
    },
    {
      provide: AanbodBeheren,
      inject: [TEAMBEHEER_DATABASES],
      useFactory: (databases: GemeenteDatabases) =>
        new AanbodBeheren(
          new BeheerOpslag(databases),
          () => new Date().toISOString(),
          () => randomUUID(),
        ),
    },
  ],
})
export class BeheerModule {}

import { Module } from '@nestjs/common';
import { Audittrail } from '../audit/audittrail.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { vandaagInNederland } from '../klok.js';
import { MeldingOpslag } from './adapters/database/melding-opslag.js';
import { TeamOpslag } from './adapters/database/team-opslag.js';
import { WerkvoorraadController } from './adapters/http/werkvoorraad.controller.js';
import { MeldingInzien } from './application/melding-inzien.js';
import { MeldingOppakken } from './application/melding-oppakken.js';
import { TeamwerkvoorraadBekijken } from './application/teamwerkvoorraad-bekijken.js';
import { WerkvoorraadBekijken } from './application/werkvoorraad-bekijken.js';

// Koppelt de applicatielaag aan de adapters, met expliciete tokens (geen injectie op type).
@Module({
  controllers: [WerkvoorraadController],
  providers: [
    {
      provide: MeldingOpslag,
      useFactory: (databases: GemeenteDatabases) => new MeldingOpslag(databases),
      inject: [GemeenteDatabases],
    },
    {
      provide: TeamOpslag,
      useFactory: (databases: GemeenteDatabases) => new TeamOpslag(databases),
      inject: [GemeenteDatabases],
    },
    {
      provide: Audittrail,
      useFactory: (databases: GemeenteDatabases) => new Audittrail(databases),
      inject: [GemeenteDatabases],
    },
    {
      provide: WerkvoorraadBekijken,
      useFactory: (opslag: MeldingOpslag, audit: Audittrail) =>
        new WerkvoorraadBekijken(opslag, audit, () => vandaagInNederland()),
      inject: [MeldingOpslag, Audittrail],
    },
    {
      provide: TeamwerkvoorraadBekijken,
      useFactory: (teams: TeamOpslag, opslag: MeldingOpslag, audit: Audittrail) =>
        new TeamwerkvoorraadBekijken(teams, opslag, audit, () => vandaagInNederland()),
      inject: [TeamOpslag, MeldingOpslag, Audittrail],
    },
    {
      provide: MeldingInzien,
      useFactory: (opslag: MeldingOpslag, audit: Audittrail) =>
        new MeldingInzien(opslag, audit, () => vandaagInNederland()),
      inject: [MeldingOpslag, Audittrail],
    },
    {
      provide: MeldingOppakken,
      useFactory: (opslag: MeldingOpslag, audit: Audittrail) => new MeldingOppakken(opslag, opslag, audit),
      inject: [MeldingOpslag, Audittrail],
    },
  ],
})
export class WmoMeldingModule {}

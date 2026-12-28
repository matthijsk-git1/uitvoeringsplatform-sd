import { Global, Module } from '@nestjs/common';
import { laatsteMigratie } from '../database/migraties/index.js';
import { Beschikbaarheid } from './beschikbaarheid.js';
import { leesConfiguratie } from './configuratie.js';
import { databasesVanDeApi, GemeenteDatabases } from './gemeente-databases.js';

@Global()
@Module({
  providers: [
    { provide: GemeenteDatabases, useFactory: () => databasesVanDeApi(leesConfiguratie(process.env)) },
    {
      provide: Beschikbaarheid,
      inject: [GemeenteDatabases],
      useFactory: (databases: GemeenteDatabases) => new Beschikbaarheid(databases, laatsteMigratie()),
    },
  ],
  exports: [GemeenteDatabases, Beschikbaarheid],
})
export class GemeenteModule {}

import { Global, Module } from '@nestjs/common';
import { leesConfiguratie } from './configuratie.js';
import { GemeenteDatabases } from './gemeente-databases.js';

@Global()
@Module({
  providers: [{ provide: GemeenteDatabases, useFactory: () => new GemeenteDatabases(leesConfiguratie(process.env)) }],
  exports: [GemeenteDatabases],
})
export class GemeenteModule {}

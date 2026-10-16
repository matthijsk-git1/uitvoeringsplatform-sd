import { Module } from '@nestjs/common';
import { GemeenteModule } from './gemeente/gemeente.module.js';
import { GezondheidModule } from './gezondheid/gezondheid.module.js';

@Module({ imports: [GemeenteModule, GezondheidModule] })
export class AppModule {}

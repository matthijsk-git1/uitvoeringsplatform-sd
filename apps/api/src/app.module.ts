import { Module } from '@nestjs/common';
import { AuthenticatieModule } from './authenticatie/authenticatie.module.js';
import { GemeenteModule } from './gemeente/gemeente.module.js';
import { GezondheidModule } from './gezondheid/gezondheid.module.js';
import { IkModule } from './ik/ik.module.js';

@Module({ imports: [AuthenticatieModule, GemeenteModule, GezondheidModule, IkModule] })
export class AppModule {}

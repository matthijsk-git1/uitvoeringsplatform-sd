import { Module } from '@nestjs/common';
import { AuthenticatieModule } from './authenticatie/authenticatie.module.js';
import { BeheerModule } from './beheer/beheer.module.js';
import { GemeenteModule } from './gemeente/gemeente.module.js';
import { GezondheidModule } from './gezondheid/gezondheid.module.js';
import { IkModule } from './ik/ik.module.js';
import { LogModule } from './log/log.module.js';
import { ObjectopslagModule } from './objectopslag/objectopslag.module.js';
import { WmoMeldingModule } from './wmo-melding/wmo-melding.module.js';

@Module({
  imports: [
    AuthenticatieModule,
    BeheerModule,
    GemeenteModule,
    GezondheidModule,
    IkModule,
    LogModule,
    ObjectopslagModule,
    WmoMeldingModule,
  ],
})
export class AppModule {}

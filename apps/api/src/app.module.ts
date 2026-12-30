import { Module } from '@nestjs/common';
import { AuthenticatieModule } from './authenticatie/authenticatie.module.js';
import { BeheerModule } from './beheer/beheer.module.js';
import { BerichtenModule } from './berichten/berichten.module.js';
import { GebruikModule } from './gebruik/gebruik.module.js';
import { GemeenteModule } from './gemeente/gemeente.module.js';
import { GezondheidModule } from './gezondheid/gezondheid.module.js';
import { IkModule } from './ik/ik.module.js';
import { InkomenModule } from './inkomen/inkomen.module.js';
import { JeugdModule } from './jeugd/jeugd.module.js';
import { LogModule } from './log/log.module.js';
import { ObjectopslagModule } from './objectopslag/objectopslag.module.js';
import { RaadplegingenModule } from './raadplegingen/raadplegingen.module.js';
import { WmoAanvraagModule } from './wmo-aanvraag/wmo-aanvraag.module.js';
import { WmoMeldingModule } from './wmo-melding/wmo-melding.module.js';

@Module({
  imports: [
    AuthenticatieModule,
    BeheerModule,
    BerichtenModule,
    GebruikModule,
    GemeenteModule,
    GezondheidModule,
    IkModule,
    InkomenModule,
    JeugdModule,
    LogModule,
    ObjectopslagModule,
    RaadplegingenModule,
    WmoAanvraagModule,
    WmoMeldingModule,
  ],
})
export class AppModule {}

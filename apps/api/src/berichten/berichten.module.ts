import { Module } from '@nestjs/common';
import { Inkomensberichten } from '../inkomen/application/inkomensberichten.js';
import { InkomenModule } from '../inkomen/inkomen.module.js';
import { JeugdModule } from '../jeugd/jeugd.module.js';
import { Jeugdberichten } from '../jeugd/application/jeugdberichten.js';
import { Berichten } from '../wmo-melding/application/berichten.js';
import { WmoMeldingModule } from '../wmo-melding/wmo-melding.module.js';
import { PostvakController } from './postvak.controller.js';
import { Postvak } from './postvak.js';

/** Voegt de berichten van de domeinen samen. Een nieuw domein met berichten is hier één bron erbij. */
@Module({
  imports: [WmoMeldingModule, JeugdModule, InkomenModule],
  controllers: [PostvakController],
  providers: [
    {
      provide: Postvak,
      useFactory: (wmo: Berichten, jeugd: Jeugdberichten, inkomen: Inkomensberichten) =>
        new Postvak(wmo, jeugd, inkomen),
      inject: [Berichten, Jeugdberichten, Inkomensberichten],
    },
  ],
})
export class BerichtenModule {}

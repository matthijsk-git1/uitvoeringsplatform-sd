import { Module } from '@nestjs/common';
import { JeugdModule } from '../jeugd/jeugd.module.js';
import { Jeugdberichten } from '../jeugd/application/jeugdberichten.js';
import { Berichten } from '../wmo-melding/application/berichten.js';
import { WmoMeldingModule } from '../wmo-melding/wmo-melding.module.js';
import { PostvakController } from './postvak.controller.js';
import { Postvak } from './postvak.js';

/** Voegt de berichten van de domeinen samen. Een derde domein met berichten is hier één bron erbij. */
@Module({
  imports: [WmoMeldingModule, JeugdModule],
  controllers: [PostvakController],
  providers: [
    {
      provide: Postvak,
      useFactory: (wmo: Berichten, jeugd: Jeugdberichten) => new Postvak(wmo, jeugd),
      inject: [Berichten, Jeugdberichten],
    },
  ],
})
export class BerichtenModule {}

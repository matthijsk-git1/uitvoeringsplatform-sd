import { Module } from '@nestjs/common';
import { Inkomensraadplegingen } from '../inkomen/application/inkomensraadplegingen.js';
import { InkomenModule } from '../inkomen/inkomen.module.js';
import { Jeugdraadplegingen } from '../jeugd/application/jeugdraadplegingen.js';
import { JeugdModule } from '../jeugd/jeugd.module.js';
import { WmoRaadplegingen } from '../wmo-melding/application/wmo-raadplegingen.js';
import { WmoMeldingModule } from '../wmo-melding/wmo-melding.module.js';
import { RaadplegingenBekijken } from './application/raadplegingen-bekijken.js';
import { RaadplegingenController } from './raadplegingen.controller.js';

/** Voegt de raadplegingen van de domeinen samen. Een domein erbij is hier één bron erbij. */
@Module({
  imports: [WmoMeldingModule, InkomenModule, JeugdModule],
  controllers: [RaadplegingenController],
  providers: [
    {
      provide: RaadplegingenBekijken,
      useFactory: (wmo: WmoRaadplegingen, inkomen: Inkomensraadplegingen, jeugd: Jeugdraadplegingen) =>
        new RaadplegingenBekijken(wmo, inkomen, jeugd),
      inject: [WmoRaadplegingen, Inkomensraadplegingen, Jeugdraadplegingen],
    },
  ],
})
export class RaadplegingenModule {}

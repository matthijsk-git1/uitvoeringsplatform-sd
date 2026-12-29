import { Module } from '@nestjs/common';
import { WmoRaadplegingen } from '../wmo-melding/application/wmo-raadplegingen.js';
import { WmoMeldingModule } from '../wmo-melding/wmo-melding.module.js';
import { RaadplegingenBekijken } from './application/raadplegingen-bekijken.js';
import { RaadplegingenController } from './raadplegingen.controller.js';

/** Voegt de raadplegingen van de domeinen samen. Een domein erbij is hier één bron erbij. */
@Module({
  imports: [WmoMeldingModule],
  controllers: [RaadplegingenController],
  providers: [
    {
      provide: RaadplegingenBekijken,
      useFactory: (wmo: WmoRaadplegingen) => new RaadplegingenBekijken(wmo),
      inject: [WmoRaadplegingen],
    },
  ],
})
export class RaadplegingenModule {}

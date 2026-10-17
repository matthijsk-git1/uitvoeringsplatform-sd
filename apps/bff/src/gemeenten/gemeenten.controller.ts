import { Controller, Get, Inject } from '@nestjs/common';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';

export interface Gemeente {
  readonly id: string;
  readonly naam: string;
}

// De naam op het startscherm. Er is geen bron voor weergavenamen; de code met een hoofdletter
// volstaat voor de synthetische gemeenten. [A]
const weergavenaam = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' ');

/** De gemeenten waarbij je kunt inloggen, voor het startscherm (ADR-0018). Openbaar. */
@Controller('auth/gemeenten')
export class GemeentenController {
  constructor(@Inject(CONFIGURATIE) private readonly configuratie: Configuratie) {}

  @Get()
  lijst(): Gemeente[] {
    return this.configuratie.gemeenten.map(({ gemeente }) => ({ id: gemeente, naam: weergavenaam(gemeente) }));
  }
}

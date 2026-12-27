import type { OnModuleDestroy } from '@nestjs/common';
import { Objectopslag } from '../../objectopslag/objectopslag.js';

/**
 * De documenten van Inkomen: een eigen bucket per gemeente, met de sleutel inkomen_<gemeente> (ADR-0050, optie 3A). Een eigen klasse en dus een eigen
 * token: zo krijgt geen module van de Wmo of Jeugd haar, en krijgt Inkomen niet per ongeluk de gewone opslag.
 */
export class InkomensInhoudsopslag extends Objectopslag implements OnModuleDestroy {
  onModuleDestroy(): void {
    this.sluit();
  }
}

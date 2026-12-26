import { createHash } from 'node:crypto';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Inhoudsopslag } from './inhoudsopslag.js';

/** De objectopslag in het geheugen, per gemeente apart. Doet niet mee aan een transactie, net als de echte. */
export class GeheugenInhoudsopslag implements Inhoudsopslag {
  objecten = new Map<string, Uint8Array>();
  /** Zonder argument genummerd; op een echte database moet een sleutel uniek zijn. */
  constructor(private readonly nieuweSleutel?: () => string) {}

  /** Elke keer dat er inhoud werd opgehaald. */
  gehaald: string[] = [];
  /** Wat er gebeurt terwijl de inhoud wordt opgeslagen, bijvoorbeeld een herverdeling. */
  tijdensBewaren: () => void = () => {};

  async bewaar(gemeente: GemeenteId, inhoud: Uint8Array) {
    this.tijdensBewaren();
    const sleutel = this.nieuweSleutel?.() ?? `obj-${this.objecten.size + 1}`;
    this.objecten.set(`${gemeente}/${sleutel}/v1`, inhoud);
    return {
      sleutel,
      versie: 'v1',
      sha256: createHash('sha256').update(inhoud).digest('hex'),
      grootte: inhoud.byteLength,
    };
  }

  async haal(gemeente: GemeenteId, o: { readonly sleutel: string; readonly versie: string }) {
    const inhoud = this.objecten.get(`${gemeente}/${o.sleutel}/${o.versie}`);
    if (inhoud === undefined) throw new Error('geen object');
    this.gehaald.push(o.sleutel);
    return inhoud;
  }
}

import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn } from '../../personen/domain/koppelen.js';
import type { Kindsleutels } from '../application/kindsleutels.js';

// De sleutel waarmee een ouder een kind kiest (ADR-0043, optie 2A; R-037; dreigingsmodel `jeugd.md` JG-S2): een HMAC over
// gemeente, ouder en kind, met een geheim van de API. Niets wordt bewaard. Zonder geheim zou een hash over een BSN na te
// rekenen zijn; daarom start de API niet zonder `KINDSLEUTEL_GEHEIM`.

const geheimSchema = z.object({ KINDSLEUTEL_GEHEIM: z.string().min(32) });

/** Leest het geheim; de fout noemt alleen de naam van de variabele. */
export function leesKindsleutelGeheim(omgeving: Readonly<Record<string, string | undefined>>): string {
  const uitkomst = geheimSchema.safeParse(omgeving);
  if (!uitkomst.success) throw new Error('Ongeldige of ontbrekende configuratie: KINDSLEUTEL_GEHEIM');
  return uitkomst.data.KINDSLEUTEL_GEHEIM;
}

export class HmacKindsleutels implements Kindsleutels {
  readonly #geheim: string;

  constructor(geheim: string) {
    this.#geheim = geheim;
  }

  sleutel(gemeente: GemeenteId, ouder: Bsn, kind: Bsn): string {
    // Een vaste scheiding: een gemeentenaam en een BSN bevatten geen `|`.
    return createHmac('sha256', this.#geheim).update(`kind|${gemeente}|${ouder}|${kind}`).digest('base64url');
  }

  past(sleutel: string, gemeente: GemeenteId, ouder: Bsn, kind: Bsn): boolean {
    const verwacht = Buffer.from(this.sleutel(gemeente, ouder, kind));
    const gegeven = Buffer.from(sleutel);
    return gegeven.length === verwacht.length && timingSafeEqual(gegeven, verwacht);
  }
}

import { stilstandVan } from '../../afwijzen/domain/aanvulling.js';
import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { geldendeAanvulling } from '../domain/aanvulvraag.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';
import { uitersteAntwoorddag } from '../domain/verzoek.js';
import type { Jeugdaanvraag } from './jeugdopslag.js';
import type { Jeugdzaak } from './jeugdwerkopslag.js';

/** De uiterste beslisdatum met uitleg (R-038); `einddatum` is null als de feestdagentabel het jaar niet kent (ADR-0015), en zolang de termijn stilstaat. */
export interface Beslissing {
  readonly einddatum: Kalenderdatum | null;
  readonly uitleg: string;
  /** Wacht de gemeente op een aanvulling (R-094)? Dan is er nog geen einddatum. */
  readonly staatStil: boolean;
}

const ONBEKENDE_TERMIJN = 'De uiterste datum van het besluit is voor deze aanvraag niet te berekenen.';

/**
 * Na een verwijzing de uiterste antwoorddag aan de aanbieder (R-112): de vijfde werkdag na ontvangst. Anders de beslistermijn, met het uitstel waarmee de ouder instemde en de
 * dagen waarop de gemeente op een aanvulling wachtte (R-094).
 */
export function beslissingVoor(
  {
    weg,
    datumVanOntvangst,
    uitstel,
    aanvulling,
  }: Pick<Jeugdaanvraag, 'datumVanOntvangst' | 'uitstel' | 'aanvulling'> & Pick<Jeugdzaak, 'weg'>,
  vandaag: Kalenderdatum,
): Beslissing {
  return binnenDeTabel(
    () => {
      if (weg === 'verwijzing') return antwoordUiterlijk(datumVanOntvangst);
      const geldend = geldendeAanvulling(aanvulling);
      const stilstand = geldend === undefined ? null : stilstandVan(geldend, vandaag);
      const { einddatum, uitleg } = bepaalBeslistermijn(datumVanOntvangst, uitstel, stilstand);
      return { einddatum, uitleg, staatStil: einddatum === null };
    },
    () => ({ einddatum: null, uitleg: ONBEKENDE_TERMIJN, staatStil: false }),
  );
}

function antwoordUiterlijk(datumVanOntvangst: Kalenderdatum): Beslissing {
  const einddatum = uitersteAntwoorddag(datumVanOntvangst);
  return {
    einddatum,
    uitleg:
      `De aanbieder moet uiterlijk op ${formatteerLang(einddatum)} een toewijzing of een antwoord hebben: vijf werkdagen na het verzoek van ` +
      `${formatteerLang(datumVanOntvangst)} (iJw 3.2, OP274).`,
    staatStil: false,
  };
}

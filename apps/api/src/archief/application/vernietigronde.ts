import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';

// R-036 Eén ronde van het beheercommando dat vernietigt (docs/context/archief/regels.md; ADR-0041, optie 6A). Elk domein zegt welke zaken aan de beurt zijn en wat er met
// een zaak gebeurt; de grens per run, het overslaan van een bezette zaak en het verslag zijn voor elk domein gelijk.

/** Wat een ronde deed, of zou doen: alleen nummers van zaken en aantallen, geen persoonsgegevens. */
export interface Rondeverslag {
  readonly gemeente: GemeenteId;
  /** false: er is niets vernietigd, het verslag zegt wat een echte run zou doen. */
  readonly uitgevoerd: boolean;
  /** Vernietigd, of zonder `voerUit`: aan de beurt met een akkoord dat geldt. */
  readonly vernietigd: readonly string[];
  readonly geweigerd: readonly {
    readonly zaak: string;
    /** Een vaste tekst uit het domein; nooit iets uit de zaak. */
    readonly reden: string;
    /** Het team van de zaak heeft geen teamleider: niemand kan haar beoordelen (ADR-0041). */
    readonly zonderTeamleider: boolean;
  }[];
  /** Een andere transactie hield de zaak vast; een volgende run probeert het opnieuw. */
  readonly bezet: readonly string[];
  /** Zoveel zaken bleven liggen omdat de run aan zijn grens zat; een volgende run gaat verder. */
  readonly uitgesteld: number;
  readonly documenten: number;
  readonly personen: number;
}

/** Hoogstens zoveel zaken per run en per domein [P]: elke zaak is een eigen transactie met een lock (dreigingsmodel VN-D1). */
export const HOOGSTENS_PER_RUN = 500;

export interface Rondeopties {
  readonly voerUit: boolean;
  /** Alleen deze zaken, met dezelfde toetsen. Een nummer van een ander domein doet niets. */
  readonly zaken?: readonly string[] | undefined;
  readonly hoogstens?: number | undefined;
}

export type Uitkomst =
  | { readonly soort: 'vernietigd'; readonly documenten: number; readonly personen: number }
  | { readonly soort: 'geweigerd'; readonly reden: string; readonly zonderTeamleider: boolean }
  | { readonly soort: 'overgeslagen' };

/** Wat een domein zelf doet. */
export interface Vernietigroute {
  /** De zaken die op de lijst kunnen staan of een akkoord hebben; die met een akkoord eerst (`opVolgorde`). */
  aanDeBeurt(): Promise<readonly string[]>;
  /** In één eigen transactie. Werpt `MeldingBezet` als een ander de zaak vasthoudt. */
  behandel(zaak: string): Promise<Uitkomst>;
  /** Een auditregel. Die neemt geen lock, dus wacht niet op wie de zaak vasthoudt (ADR-0033). */
  meldBezet(zaak: string): Promise<void>;
}

export async function vernietigronde(
  gemeente: GemeenteId,
  opties: Rondeopties,
  route: Vernietigroute,
): Promise<Rondeverslag> {
  const alle = opties.zaken === undefined ? await route.aanDeBeurt() : [...new Set(opties.zaken)].sort();
  const zaken = alle.slice(0, opties.hoogstens ?? HOOGSTENS_PER_RUN);
  const vernietigd: string[] = [];
  const geweigerd: Rondeverslag['geweigerd'][number][] = [];
  const bezet: string[] = [];
  let documenten = 0;
  let personen = 0;
  for (const zaak of zaken) {
    let uitkomst: Uitkomst;
    try {
      uitkomst = await route.behandel(zaak);
    } catch (fout) {
      if (!(fout instanceof MeldingBezet)) throw fout;
      await route.meldBezet(zaak);
      bezet.push(zaak);
      continue;
    }
    if (uitkomst.soort === 'vernietigd') {
      vernietigd.push(zaak);
      documenten += uitkomst.documenten;
      personen += uitkomst.personen;
    } else if (uitkomst.soort === 'geweigerd') {
      geweigerd.push({ zaak, reden: uitkomst.reden, zonderTeamleider: uitkomst.zonderTeamleider });
    }
  }
  const uitgesteld = alle.length - zaken.length;
  return { gemeente, uitgevoerd: opties.voerUit, vernietigd, geweigerd, bezet, uitgesteld, documenten, personen };
}

/**
 * De zaken met een akkoord eerst: alleen die kunnen weg. Anders zou een run met meer zaken dan de grens telkens dezelfde zaken zonder akkoord bekijken en kwamen de
 * zaken met een akkoord daarachter nooit aan de beurt.
 */
export function opVolgorde(metAkkoord: readonly string[], opDeLijst: readonly string[]): string[] {
  const eerst = new Set(metAkkoord);
  return [...[...eerst].sort(), ...[...new Set(opDeLijst)].filter((z) => !eerst.has(z)).sort()];
}

/** De verslagen van de domeinen als één verslag, in de volgorde waarin ze liepen. */
export function voegSamen(verslagen: readonly [Rondeverslag, ...Rondeverslag[]]): Rondeverslag {
  const som = (veld: 'uitgesteld' | 'documenten' | 'personen') => verslagen.reduce((n, v) => n + v[veld], 0);
  const [{ gemeente, uitgevoerd }] = verslagen;
  return {
    gemeente,
    uitgevoerd,
    vernietigd: verslagen.flatMap((v) => v.vernietigd),
    geweigerd: verslagen.flatMap((v) => v.geweigerd),
    bezet: verslagen.flatMap((v) => v.bezet),
    uitgesteld: som('uitgesteld'),
    documenten: som('documenten'),
    personen: som('personen'),
  };
}

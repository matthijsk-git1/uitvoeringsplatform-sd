import { meldingsdatumUit } from './meldingsdatum.js';
import { type Kalenderdatum, plusMaanden } from '../../kalender/domain/kalenderdatum.js';

// Het verslag van het onderzoek (docs/context/wmo-melding/regels.md R-012 t/m R-014; besluiten-briefing-d.md;
// ADR-0028).
// - B-001, Wmo 2015 art. 2.3.2 lid 4, onderdelen a t/m g: de zeven onderwerpen van het onderzoek. De
//   wettekst staat letterlijk in docs/context/wmo-melding/zeven-onderwerpen.md; een test bewaakt dat de
//   code gelijk is. Wijzig beide samen.
// - R-012 [P]: een concept mag onvolledig zijn. Per onderwerp inhoud, of `niet van toepassing` met een
//   reden (punt 5), nooit beide; de herkomst is vrije tekst tot D4 de documenten brengt (punt 19).
// - R-013 [P]: het onderzoek is uitgevoerd op het tijdstip van de eerste verstrekte versie, de dag in
//   Nederlandse tijd (punt 1, zoals besluit B4); binnen de termijn als die dag niet na het einde van de
//   onderzoekstermijn ligt (R-001).

export const ONDERWERPEN = [
  { letter: 'a', wettekst: 'de behoeften, persoonskenmerken en de voorkeuren van de cliënt;' },
  {
    letter: 'b',
    wettekst:
      'de mogelijkheden om op eigen kracht of met gebruikelijke hulp zijn zelfredzaamheid of zijn participatie te verbeteren of te voorzien in zijn behoefte aan beschermd wonen of opvang;',
  },
  {
    letter: 'c',
    wettekst:
      'de mogelijkheden om met mantelzorg of hulp van andere personen uit zijn sociale netwerk te komen tot verbetering van zijn zelfredzaamheid of zijn participatie of te voorzien in zijn behoefte aan beschermd wonen of opvang;',
  },
  { letter: 'd', wettekst: 'de behoefte aan maatregelen ter ondersteuning van de mantelzorger van de cliënt;' },
  {
    letter: 'e',
    wettekst:
      'de mogelijkheden om met gebruikmaking van een algemene voorziening of door het verrichten van maatschappelijk nuttige activiteiten te komen tot verbetering van zijn zelfredzaamheid of zijn participatie, onderscheidenlijk de mogelijkheden om met gebruikmaking van een algemene voorziening te voorzien in zijn behoefte aan beschermd wonen of opvang;',
  },
  {
    letter: 'f',
    wettekst:
      'de mogelijkheden om door middel van samenwerking met zorgverzekeraars en zorgaanbieders als bedoeld in de Zorgverzekeringswet en partijen op het gebied van publieke gezondheid, jeugdhulp, onderwijs, welzijn, wonen, werk en inkomen, te komen tot een zo goed mogelijk afgestemde dienstverlening met het oog op de behoefte aan verbetering van zijn zelfredzaamheid, zijn participatie of aan beschermd wonen of opvang;',
  },
  {
    letter: 'g',
    wettekst:
      'welke bijdragen in de kosten de cliënt met toepassing van het bepaalde bij of krachtens de artikelen 2.1.4 en 2.1.4a, verschuldigd zal zijn.',
  },
] as const;

export type Letter = (typeof ONDERWERPEN)[number]['letter'];

export const LETTERS: readonly Letter[] = ONDERWERPEN.map((o) => o.letter);

/** [P] Grenzen tegen misbruik; ruim genoeg voor een verslag, te klein voor een bijlage. */
const MAX_INHOUD = 10_000;
const MAX_REDEN = 1_000;
const MAX_HERKOMST = 200;

/** Een onderwerp zoals de consulent het opgeeft. */
export interface OnderwerpInvoer {
  readonly letter: string;
  readonly inhoud?: string | undefined;
  readonly nietVanToepassing?: { readonly reden: string } | undefined;
  readonly herkomst?: string | undefined;
}

/** Een onderwerp zoals het in het concept staat. */
export interface Onderwerp {
  readonly letter: Letter;
  readonly inhoud: string | null;
  readonly nietVanToepassingReden: string | null;
  readonly herkomst: string | null;
}

/** Hoe een onderwerp ervoor staat; afgeleid, niet opgeslagen. */
export type Stand = 'ingevuld' | 'niet van toepassing' | 'leeg';

export function standVan(onderwerp: Pick<Onderwerp, 'inhoud' | 'nietVanToepassingReden'>): Stand {
  if (onderwerp.inhoud !== null) return 'ingevuld';
  return onderwerp.nietVanToepassingReden !== null ? 'niet van toepassing' : 'leeg';
}

export type Concepttoets =
  | { readonly geldig: true; readonly onderwerpen: readonly Onderwerp[] }
  | {
      readonly geldig: false;
      readonly fout: string;
      /** Het onderwerp dat niet klopt; ontbreekt bij een onbekende letter (ADR-0028, aanvulling 2026-12-04). */
      readonly letter?: Letter;
    };

const leeg = (tekst: string | undefined): string | null => {
  const t = tekst?.trim() ?? '';
  return t === '' ? null : t;
};

/** Toetst de onderwerpen van een concept (R-012). Ontbrekende letters blijven leeg. */
export function toetsConcept(invoer: readonly OnderwerpInvoer[]): Concepttoets {
  const gezien = new Set<string>();
  const onderwerpen: Onderwerp[] = [];
  for (const o of invoer) {
    const letter = LETTERS.find((l) => l === o.letter);
    if (letter === undefined) return { geldig: false, fout: `onbekend onderwerp ${o.letter}` };
    if (gezien.has(letter)) return { geldig: false, fout: `onderwerp ${letter} dubbel`, letter };
    gezien.add(letter);
    const inhoud = leeg(o.inhoud);
    const herkomst = leeg(o.herkomst);
    let reden: string | null = null;
    if (o.nietVanToepassing !== undefined) {
      reden = leeg(o.nietVanToepassing.reden);
      if (reden === null) return { geldig: false, fout: `onderwerp ${letter}: reden ontbreekt`, letter };
      if (inhoud !== null) {
        return { geldig: false, fout: `onderwerp ${letter} heeft inhoud én niet van toepassing`, letter };
      }
    }
    if (
      (inhoud?.length ?? 0) > MAX_INHOUD ||
      (reden?.length ?? 0) > MAX_REDEN ||
      (herkomst?.length ?? 0) > MAX_HERKOMST
    ) {
      return { geldig: false, fout: `onderwerp ${letter}: te lang`, letter };
    }
    onderwerpen.push({ letter, inhoud, nietVanToepassingReden: reden, herkomst });
  }
  return { geldig: true, onderwerpen };
}

/**
 * R-014: verstrekken kan alleen als elk van de zeven onderwerpen is ingevuld, of niet van toepassing is
 * met een reden (punt 5). Een leeg onderwerp is een invoerfout; de fout noemt de lege letters.
 */
export function toetsVerstrekken(
  onderwerpen: readonly Pick<Onderwerp, 'letter' | 'inhoud' | 'nietVanToepassingReden'>[],
): { readonly geldig: true } | { readonly geldig: false; readonly leeg: readonly Letter[]; readonly fout: string } {
  const per = new Map(onderwerpen.map((o) => [o.letter, o]));
  const leegLetters = LETTERS.filter((letter) => {
    const o = per.get(letter);
    return o === undefined || standVan(o) === 'leeg';
  });
  return leegLetters.length === 0
    ? { geldig: true }
    : { geldig: false, leeg: leegLetters, fout: `onderwerp ${leegLetters.join(', ')} leeg` };
}

/** [P] Ouder dan een half jaar (R-092 van wmo-aanvraag): de situatie van de cliënt kan dan veranderd zijn. */
export const isVerouderd = (laatsteVerslagOp: Kalenderdatum, aanvraagdatum: Kalenderdatum): boolean =>
  aanvraagdatum > plusMaanden(laatsteVerslagOp, 6);

export interface OnderzoekUitgevoerd {
  /** ISO-tijdstip van de eerste verstrekte versie, of null. */
  readonly uitgevoerdOp: string | null;
  readonly dag: Kalenderdatum | null;
  /** null als nog niet uitgevoerd, of als het einde van de termijn niet te bepalen is. */
  readonly binnenTermijn: 'ja' | 'nee' | null;
}

export function onderzoekUitgevoerd(
  eersteVerstrekking: string | null,
  einddatum: Kalenderdatum | null,
): OnderzoekUitgevoerd {
  if (eersteVerstrekking === null) return { uitgevoerdOp: null, dag: null, binnenTermijn: null };
  const dag = meldingsdatumUit(eersteVerstrekking);
  const binnenTermijn = einddatum === null ? null : dag <= einddatum ? 'ja' : 'nee';
  return { uitgevoerdOp: eersteVerstrekking, dag, binnenTermijn };
}

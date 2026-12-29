import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { geplandeVersies, hoogsteVersie, type Regelversie, soortOp } from '../../wmo-melding/domain/verdeelregel.js';
import type { Beheerfout } from './beheer.js';

// R-076 De beheerder kiest hoe een team nieuwe meldingen verdeelt (docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29; akkoord van
// Matthijs op 2026-12-28). Eigen productregel [P]. Vandaag komt binnen als parameter.

/** Op wijk is nog niet te kiezen: een melding uit het portaal heeft geen wijkcode (R-009). */
export const VERDEELKEUZES = ['caseload', 'geen'] as const;
export type Verdeelkeuze = (typeof VERDEELKEUZES)[number];

/** Zag de beheerder een oudere stand dan er nu is, dan overschrijft hij niet wat een ander intussen deed. */
const magVerder = (versies: readonly Regelversie[], gezien: number): Beheerfout | null =>
  gezien === hoogsteVersie(versies) ? null : 'intussen gewijzigd';

/** Een wijziging gaat vandaag of later in, en verandert iets aan wat er op die dag zou gelden. */
export function magKeuzeIngaan(
  versies: readonly Regelversie[],
  keuze: Verdeelkeuze,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  if (ingangsdag < vandaag) return 'dag in het verleden';
  return soortOp(versies, ingangsdag) === keuze ? 'niets veranderd' : null;
}

/** Vastleggen: ook de stand die de beheerder zag, moet nog kloppen. */
export const magKiezen = (
  versies: readonly Regelversie[],
  gezien: number,
  ...rest: [keuze: Verdeelkeuze, ingangsdag: Kalenderdatum, vandaag: Kalenderdatum]
): Beheerfout | null => magVerder(versies, gezien) ?? magKeuzeIngaan(versies, ...rest);

/** Alleen wat nog moet ingaan, is terug te nemen; daarna is een nieuwe wijziging nodig. */
export function magKeuzeIntrekken(
  versies: readonly Regelversie[],
  gezien: number,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  const fout = magVerder(versies, gezien);
  if (fout !== null) return fout;
  return geplandeVersies(versies, vandaag).some((v) => v.geldtVan === ingangsdag) ? null : 'geen geplande wijziging';
}

/** Hoeveel consulenten van een team er op een dag meedoen; geen namen (BE-I1). */
export interface Bezetting {
  readonly doenMee: number;
  readonly afwezig: number;
  readonly nooitIngelogd: number;
}

/** De nieuwe meldingen van een team die nu zonder consulent liggen. */
export interface Onverdeeld {
  /** Deze verdeelt het systeem nog, als het team een regel heeft. */
  readonly teVerdelen: number;
  /** Deze wijst de teamleider toe: ze kwamen uit een ander team, of de regel vond eerder niemand. */
  readonly voorTeamleider: number;
}

export interface Verdeelgevolgen {
  /** Op de ingangsdag; null bij `geen`, want dan verdeelt het systeem niet. */
  readonly consulenten: Bezetting | null;
  /** Wat er nu ligt: hoeveel er in de eerste ronde op de ingangsdag een consulent krijgen, en hoeveel er bij de teamleider blijven. */
  readonly meldingen: { readonly krijgenConsulent: number; readonly blijvenLiggen: number };
}

export function verdeelgevolgen(keuze: Verdeelkeuze, bezetting: Bezetting, onverdeeld: Onverdeeld): Verdeelgevolgen {
  // Doet niemand mee, dan vindt de regel niemand (R-009, C-R03).
  const verdeelt = keuze === 'caseload' && bezetting.doenMee > 0;
  return {
    consulenten: keuze === 'caseload' ? bezetting : null,
    meldingen: {
      krijgenConsulent: verdeelt ? onverdeeld.teVerdelen : 0,
      blijvenLiggen: onverdeeld.voorTeamleider + (verdeelt ? 0 : onverdeeld.teVerdelen),
    },
  };
}

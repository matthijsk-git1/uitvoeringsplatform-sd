import { type Kalenderdatum, kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import { type AanvragenMogelijk, aanvragenMogelijk } from '../../wmo-melding/domain/reactie.js';
import { toetsDagVanOntvangst } from './aanvraagdatum.js';
import { bepaalBeslistermijn } from './beslistermijn.js';

// R-025 De aanvraag (docs/context/wmo-aanvraag/regels.md; besluiten-briefing-e.md punt 1 en 2; PL2, PL3).
// - B-007, Awb art. 1:3 lid 3, 4:1 en 4:2 lid 1 [F]: een aanvraag is een schriftelijk verzoek om een besluit, met een
//   aanduiding van de gevraagde beschikking. Art. 2:13 en 2:20 [F]: elektronisch mag; ontvangen op het tijdstip waarop
//   het bericht het systeem bereikt.
// - B-001, Wmo 2015 art. 2.3.2 lid 9 [F]: een aanvraag kan pas nadat het onderzoek is uitgevoerd, tenzij het niet
//   binnen de termijn is uitgevoerd (R-016).
// - Eén aanvraag per melding, voor één voorziening uit de lijst van de gemeente; in het portaal door de cliënt, of
//   geregistreerd door de consulent als ze per post, per e-mail of aan de balie binnenkwam [P].

/** De weg waarlangs een aanvraag binnenkwam die de consulent registreert (R-025). */
export const WEGEN_BIJ_REGISTREREN = ['post', 'e-mail', 'balie'] as const;
export type WegBijRegistreren = (typeof WEGEN_BIJ_REGISTREREN)[number];
export type Weg = 'portaal' | WegBijRegistreren;

/** Een voorziening uit de lijst van de gemeente (PL3). */
export interface Voorziening {
  readonly id: string;
  readonly naam: string;
}

/**
 * R-016 op de aanvraagdatum (R-025): kan op die dag een aanvraag worden gedaan? Het onderzoek telt als uitgevoerd
 * als het verslag op of vóór de aanvraagdatum is verstrekt. Bij registreren is de aanvraagdatum de dag van ontvangst,
 * niet de dag van registreren [A]: het gaat om wanneer de aanvraag is gedaan.
 */
export function aanvragenMogelijkOp(
  aanvraagdatum: Kalenderdatum,
  onderzoekUitgevoerdOp: Kalenderdatum | null,
  /** Null als het einde niet te bepalen is (ADR-0015); dan telt alleen of het onderzoek is uitgevoerd. */
  eindeOnderzoekstermijn: Kalenderdatum | null,
): AanvragenMogelijk {
  const uitgevoerd = onderzoekUitgevoerdOp !== null && onderzoekUitgevoerdOp <= aanvraagdatum;
  return aanvragenMogelijk(uitgevoerd ? onderzoekUitgevoerdOp : null, eindeOnderzoekstermijn, aanvraagdatum);
}

/** De uitleg bij een weigering op R-016, zoals R-025 hem voor de inwoner geeft. */
export const NOG_NIET_MOGELIJK =
  'U kunt nog geen aanvraag doen. Dat kan nadat het onderzoek is uitgevoerd, of als het onderzoek niet binnen zes ' +
  'weken klaar is (Wmo 2015, art. 2.3.2 lid 9).';

export interface Registratie {
  readonly voorziening: string;
  readonly weg: WegBijRegistreren;
  readonly dagVanOntvangst: Kalenderdatum;
}

export type Registratiefout =
  | 'voorziening ontbreekt'
  | 'onbekende weg'
  | 'dag van ontvangst ontbreekt of is geen datum'
  | 'dag van ontvangst in de toekomst';

function alsKalenderdatum(tekst: string | undefined): Kalenderdatum | undefined {
  if (tekst === undefined) return undefined;
  try {
    return kalenderdatum(tekst);
  } catch {
    return undefined;
  }
}

/**
 * Toetst de vorm van een registratie door de consulent (R-025): een voorziening, een weg uit de lijst en een dag van
 * ontvangst die een kalenderdatum is en niet na de peildatum ligt (GC-134). Of de voorziening in de lijst van de
 * gemeente staat, toetst de use case.
 */
export function toetsRegistratie(
  invoer: {
    readonly voorziening?: string | undefined;
    readonly weg?: string | undefined;
    readonly dagVanOntvangst?: string | undefined;
  },
  peildatum: Kalenderdatum,
):
  | { readonly geldig: true; readonly registratie: Registratie }
  | { readonly geldig: false; readonly fout: Registratiefout } {
  const voorziening = invoer.voorziening?.trim() ?? '';
  if (voorziening === '') return { geldig: false, fout: 'voorziening ontbreekt' };
  const weg = WEGEN_BIJ_REGISTREREN.find((w) => w === invoer.weg);
  if (weg === undefined) return { geldig: false, fout: 'onbekende weg' };
  const dagVanOntvangst = alsKalenderdatum(invoer.dagVanOntvangst);
  if (dagVanOntvangst === undefined) return { geldig: false, fout: 'dag van ontvangst ontbreekt of is geen datum' };
  const dag = toetsDagVanOntvangst(dagVanOntvangst, peildatum);
  if (dag.reden !== null) return { geldig: false, fout: dag.reden };
  return { geldig: true, registratie: { voorziening, weg, dagVanOntvangst } };
}

/**
 * R-025 De ontvangstbevestiging van een aanvraag (B-007 art. 2:17 lid 1 en 2): het tijdstip van ontvangst, de
 * gevraagde voorziening en de uiterste datum van de beslissing (R-026). Dit is ook de momentopname van het bericht
 * `ontvangstbevestiging aanvraag` (R-021; art. 2:25).
 */
export interface OntvangstbevestigingAanvraag {
  readonly regel: 'R-025';
  readonly aanvraagdatum: Kalenderdatum;
  /** ISO-tijdstip van bevestigen in het portaal; null bij registreren: dan is alleen de dag bekend [A]. */
  readonly ontvangenOp: string | null;
  readonly weg: Weg;
  readonly voorziening: Voorziening;
  readonly beslistermijn: { readonly einddatum: Kalenderdatum; readonly uitleg: string };
  readonly bronnen: readonly string[];
}

export function bevestigOntvangstAanvraag(aanvraag: {
  readonly aanvraagdatum: Kalenderdatum;
  readonly ontvangenOp: string | null;
  readonly weg: Weg;
  readonly voorziening: Voorziening;
}): OntvangstbevestigingAanvraag {
  const termijn = bepaalBeslistermijn(aanvraag.aanvraagdatum);
  return {
    regel: 'R-025',
    aanvraagdatum: aanvraag.aanvraagdatum,
    ontvangenOp: aanvraag.ontvangenOp,
    weg: aanvraag.weg,
    voorziening: { id: aanvraag.voorziening.id, naam: aanvraag.voorziening.naam },
    beslistermijn: { einddatum: termijn.einddatum, uitleg: termijn.uitleg },
    bronnen: [...new Set(['B-007', ...termijn.bronnen])],
  };
}

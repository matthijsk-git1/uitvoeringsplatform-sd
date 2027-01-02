import type { Uitkomst } from './bff/besluit';

// Een geweigerde handeling rond het besluit in gewone taal (R-089): bij een veld, of als zin erboven. Het scherm leest de vaste reden van de API,
// nooit haar zin.

type Geweigerd = Exclude<Uitkomst<unknown>, { gelukt: unknown }>;

/**
 * Een uitkomst zoals een formulier van beide domeinen haar leest: gelukt, of geweigerd met de vaste reden van een 422 (leeg als er geen is) en een
 * zin voor als die reden bij geen veld hoort.
 */
export type Formulieruitkomst<T> = { gelukt: T } | { reden: string; tekst: string };

/** Een uitkomst van de Wmo; `nietGedaan` is een zin zonder punt, zoals "De vraag is niet gesteld". */
export const voorFormulier = <T>(u: Uitkomst<T>, nietGedaan: string): Formulieruitkomst<T> =>
  'gelukt' in u ? u : { reden: u.status === 422 ? u.reden : '', tekst: `${nietGedaan}. ${waarom(u)}` };

/** Het id van het element dat de focus krijgt, en de zin die erbij staat. */
export interface Veldfout {
  veld: string;
  tekst: string;
}

const STAND: Readonly<Record<string, string>> = {
  ingetrokken: 'De inwoner trok de aanvraag in.',
  doorgestuurd: 'De zaak is doorgestuurd.',
  'zaak gesloten': 'De zaak is gesloten.',
  'zaak niet gesloten': 'De zaak is al weer open.',
  'besluit aangeboden': 'Het besluit ligt bij een ander.',
  'al vastgesteld': 'De beschikking is al vastgesteld.',
  'al bekendgemaakt': 'De beschikking is al vastgesteld en bekendgemaakt.',
  'al aangeboden': 'Het besluit is al aangeboden.',
  'reactie al gevraagd': 'De inwoner is al om een reactie gevraagd.',
  'geen reactie verwacht': 'De reactie is al vastgelegd.',
  'er is een nieuwere vraag': 'Er is intussen een nieuwe vraag aan de inwoner gesteld.',
  'aanvulling al gevraagd': 'De inwoner is al om een aanvulling gevraagd.',
  'geen aanvulling gevraagd': 'Er is geen aanvulling gevraagd.',
  'stuk is er al': 'Dit is al vastgelegd.',
};

export function waarom(u: Geweigerd): string {
  if (u.status === 401) return 'Je sessie is verlopen. Wat je invulde, staat nog op dit scherm.';
  if (u.status === 404) return 'Deze melding is niet gevonden of niet (meer) aan jou toegewezen.';
  if (u.status === 503)
    return `De melding is even bezet. Probeer het ${u.opnieuwNa === null ? 'zo' : `over ${u.opnieuwNa} seconden`} opnieuw.`;
  if (u.status === 409) return `${STAND[u.reden] ?? 'De stand is veranderd.'} Vernieuw de pagina om de stand te zien.`;
  if (u.reden === 'geen afwijzing op afwijkende gegevens')
    return 'In het opgeslagen concept staat geen afwijzing die steunt op afwijkende gegevens. Sla het concept eerst op.';
  if (u.reden === 'geen cliënt bij de melding') return 'Bij deze melding staat geen cliënt.';
  return 'Probeer het opnieuw.';
}

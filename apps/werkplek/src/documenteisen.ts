import { MAX_OMSCHRIJVING } from './bff/documenten';

// De velden van het formulier om een document toe te voegen (W5), en de tekst bij het veld voor elke reden die de API
// bij een 422 geeft (ADR-0028, aanvulling 2026-12-04: de fout als vaste waarde in `reden`). Een reden die hier niet
// staat, wordt een algemene melding, geen verkeerde.

export type Veldnaam = 'bestand' | 'soort' | 'herkomst' | 'omschrijving';
export type Fouten = Partial<Record<Veldnaam, string>>;

/** De redenen van een 422 bij een document toevoegen, zoals ADR-0028 (aanvulling 2026-12-04) ze noemt. */
export type Documentreden =
  | 'onbekende soort'
  | 'onbekende herkomst'
  | 'onderwerp ontbreekt'
  | 'onderwerp te lang'
  | 'het document is leeg'
  | 'het document is groter dan 5 MB'
  | 'alleen PDF, JPEG of PNG';

const EIS_VAN_DE_API: Readonly<Record<Documentreden, Fouten>> = {
  'onbekende soort': { soort: 'Kies een soort uit de lijst.' },
  'onbekende herkomst': { herkomst: 'Kies een herkomst uit de lijst.' },
  'onderwerp ontbreekt': { omschrijving: 'Vul een omschrijving in.' },
  'onderwerp te lang': { omschrijving: `De omschrijving is langer dan ${MAX_OMSCHRIJVING} tekens.` },
  'het document is leeg': { bestand: 'Het bestand is leeg.' },
  'het document is groter dan 5 MB': { bestand: 'Het bestand is groter dan 5 MB.' },
  'alleen PDF, JPEG of PNG': { bestand: 'De inhoud van dit bestand is geen PDF, JPEG of PNG.' },
};

/** De tekst bij het veld voor de reden van een 422, of `undefined` bij een reden die de werkplek niet kent. */
export function eisBijReden(reden: string): Fouten | undefined {
  return Object.hasOwn(EIS_VAN_DE_API, reden) ? EIS_VAN_DE_API[reden as Documentreden] : undefined;
}

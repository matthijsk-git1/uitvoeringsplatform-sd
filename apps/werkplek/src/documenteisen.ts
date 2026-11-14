import { MAX_OMSCHRIJVING } from './bff/documenten';

// De velden van het formulier om een document toe te voegen (W5), en wat de API bij een 422 noemt
// (`toetsDocument` en `toetsInhoud` in apps/api/src/wmo-melding/domain/document.ts) als tekst bij het veld.
// [A] De API geeft de eis alleen als zin in `message`; een zin die hier niet staat, wordt een algemene melding, geen
// verkeerde. `documenteisen.test.ts` legt elke zin uit de domeinlaag naast deze sleutels, zodat een nieuwe of
// veranderde zin opvalt (review PR #241, K1). Een vaste reden als veld, zoals bij het verslag (ADR-0028, aanvulling
// 2026-11-14), maakt dit overbodig.

export type Veldnaam = 'bestand' | 'soort' | 'herkomst' | 'omschrijving';
export type Fouten = Partial<Record<Veldnaam, string>>;

export const EIS_VAN_DE_API: Readonly<Record<string, Fouten>> = {
  'onbekende soort': { soort: 'Kies een soort uit de lijst.' },
  'onbekende herkomst': { herkomst: 'Kies een herkomst uit de lijst.' },
  'onderwerp ontbreekt': { omschrijving: 'Vul een omschrijving in.' },
  'onderwerp te lang': { omschrijving: `De omschrijving is langer dan ${MAX_OMSCHRIJVING} tekens.` },
  'het document is leeg': { bestand: 'Het bestand is leeg.' },
  'het document is groter dan 5 MB': { bestand: 'Het bestand is groter dan 5 MB.' },
  'alleen PDF, JPEG of PNG': { bestand: 'De inhoud van dit bestand is geen PDF, JPEG of PNG.' },
};

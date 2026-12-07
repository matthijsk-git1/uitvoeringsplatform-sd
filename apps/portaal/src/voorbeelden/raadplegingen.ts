import { type Raadpleging, raadplegingenSchema } from '../bff';
import { zaak } from './zaak';

// Wie zag mijn gegevens (`GET /api/portaal/raadplegingen`, R-024): per dag samengevat, de nieuwste dag eerst, zonder
// naam, ID, team of tijdstip. De doelteksten zijn die uit `DOEL_TEKST` van de API (WZ9).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = raadplegingenSchema;

/** Een melding met onderzoek, toewijzen en koppelen, zoals V-WZ1; en een regel zonder melding. */
export const raadplegingen: Raadpleging[] = [
  {
    datum: '2026-11-18',
    rol: 'consulent',
    wat: 'bekeken',
    doel: 'het onderzoek naar uw situatie',
    aantal: 2,
    meldingsdatum: zaak.meldingsdatum,
  },
  {
    datum: '2026-11-16',
    rol: 'teamleider',
    wat: 'bekeken',
    doel: 'bewaken dat uw melding op tijd wordt behandeld, zonder de inhoud',
    aantal: 1,
    meldingsdatum: zaak.meldingsdatum,
  },
  {
    datum: '2026-11-03',
    rol: 'automatisch',
    wat: 'vastgelegd',
    doel: 'uw melding aan een consulent toewijzen',
    aantal: 1,
    meldingsdatum: zaak.meldingsdatum,
  },
  {
    datum: '2026-11-02',
    rol: 'automatisch',
    wat: 'vastgelegd',
    doel: 'vaststellen wie u bent, met uw BSN',
    aantal: 1,
    meldingsdatum: null,
  },
];

/** Een melding namens: de persoon die namens de inwoner meldde (WZ10, V-WZ2). */
export const raadplegingenBijEenMeldingNamens: Raadpleging[] = [
  {
    datum: '2026-11-03',
    rol: 'melder namens',
    wat: 'vastgelegd',
    doel: 'een melding namens u doen',
    aantal: 1,
    meldingsdatum: zaak.meldingsdatum,
  },
];

export const geenRaadplegingen: Raadpleging[] = [];

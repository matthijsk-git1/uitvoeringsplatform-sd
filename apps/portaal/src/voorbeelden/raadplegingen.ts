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

/** Na een aanvraag en een besluit (R-029, R-030): wie het besluit controleerde en wie het nam, zonder naam. */
export const raadplegingenMetBesluit: Raadpleging[] = [
  {
    datum: '2026-11-24',
    rol: 'besluitvormer',
    wat: 'vastgelegd',
    doel: 'het besluit op uw aanvraag nemen',
    aantal: 1,
    meldingsdatum: zaak.meldingsdatum,
  },
  {
    datum: '2026-11-23',
    rol: 'toetser',
    wat: 'bekeken',
    doel: 'het besluit op uw aanvraag controleren',
    aantal: 1,
    meldingsdatum: zaak.meldingsdatum,
  },
  {
    datum: '2026-11-20',
    rol: 'consulent',
    wat: 'vastgelegd',
    doel: 'een besluit op uw aanvraag voorbereiden',
    aantal: 2,
    meldingsdatum: zaak.meldingsdatum,
  },
];

/**
 * Na het bekendmaken (R-031 van wmo-aanvraag, GC-170): de gegevens gingen automatisch naar de aanbieder, met diens naam
 * (synthetisch), en de toewijzing is vastgelegd.
 */
export const raadplegingenMetVerstrekking: Raadpleging[] = [
  {
    datum: '2026-11-24',
    rol: 'automatisch',
    wat: 'verstrekt',
    doel: 'uw gegevens aan de zorgaanbieder geven die de voorziening levert',
    aantal: 1,
    meldingsdatum: zaak.meldingsdatum,
    aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
  },
  {
    datum: '2026-11-24',
    rol: 'automatisch',
    wat: 'vastgelegd',
    doel: 'uw gegevens aan de zorgaanbieder geven die de voorziening levert',
    aantal: 1,
    meldingsdatum: zaak.meldingsdatum,
  },
  ...raadplegingenMetBesluit,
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

/** Twee meldingen, met raadplegingen op dezelfde dag. */
export const raadplegingenBijTweeMeldingen: Raadpleging[] = [
  {
    datum: '2026-11-18',
    rol: 'consulent',
    wat: 'bekeken',
    doel: 'het onderzoek naar uw situatie',
    aantal: 1,
    meldingsdatum: '2026-11-07',
  },
  ...raadplegingen,
];

/** Een melding en een aanvraag voor bijzondere bijstand (R-072 van inkomen, V-I36), tot en met een betaling. */
const bijstand = { meldingsdatum: null, bijstandsaanvraagdatum: '2027-02-08' };
export const raadplegingenMetBijstand: Raadpleging[] = [
  {
    ...bijstand,
    datum: '2027-02-25',
    rol: 'automatisch',
    wat: 'vastgelegd',
    doel: 'bijzondere bijstand betalen',
    aantal: 2,
  },
  {
    ...bijstand,
    datum: '2027-02-25',
    rol: 'uitkeringsadministrateur',
    wat: 'vastgelegd',
    doel: 'bijzondere bijstand betalen',
    aantal: 1,
  },
  {
    ...bijstand,
    datum: '2027-02-24',
    rol: 'inkomensbesluitvormer',
    wat: 'vastgelegd',
    doel: 'een besluit over bijzondere bijstand nemen',
    aantal: 1,
  },
  {
    ...bijstand,
    datum: '2027-02-10',
    rol: 'inkomensconsulent',
    wat: 'bekeken',
    doel: 'een aanvraag voor bijzondere bijstand beoordelen',
    aantal: 3,
  },
  {
    ...bijstand,
    datum: '2027-02-09',
    rol: 'inkomensteamleider',
    wat: 'vastgelegd',
    doel: 'een aanvraag voor bijzondere bijstand aan een consulent toewijzen, zonder de inhoud',
    aantal: 1,
  },
  {
    ...bijstand,
    datum: '2027-02-08',
    rol: 'inkomensteamleider',
    wat: 'vastgelegd',
    doel: 'een aanvraag voor bijzondere bijstand invoeren die op papier binnenkwam',
    aantal: 1,
  },
  ...raadplegingen,
];

/** Een aanvraag jeugdhulp die de ouder zelf deed (V-J26 van jeugd), tot en met het bericht aan de aanbieder, naast een melding. */
const jeugdhulp = { meldingsdatum: null, jeugdaanvraagdatum: '2027-02-08', voornaam: 'Kyona' };
export const raadplegingenMetJeugdhulp: Raadpleging[] = [
  {
    ...jeugdhulp,
    datum: '2027-03-15',
    rol: 'automatisch',
    wat: 'verstrekt',
    doel: 'de aanbieder laten weten welke jeugdhulp is toegekend',
    aantal: 1,
    aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
  },
  {
    ...jeugdhulp,
    datum: '2027-03-15',
    rol: 'jeugdbesluitvormer',
    wat: 'vastgelegd',
    doel: 'een besluit over jeugdhulp nemen',
    aantal: 1,
  },
  {
    ...jeugdhulp,
    datum: '2027-02-10',
    rol: 'jeugdconsulent',
    wat: 'bekeken',
    doel: 'een aanvraag voor jeugdhulp beoordelen',
    aantal: 2,
  },
  {
    ...jeugdhulp,
    datum: '2027-02-09',
    rol: 'jeugdteamleider',
    wat: 'vastgelegd',
    doel: 'een aanvraag voor jeugdhulp aan een consulent toewijzen, zonder de inhoud',
    aantal: 1,
  },
  ...raadplegingen,
];

export const geenRaadplegingen: Raadpleging[] = [];

import type {
  Bericht,
  BerichtInDeLijst,
  Correctie,
  EigenDocument,
  EigenGegevens,
  EigenMelding,
  EigenVerslag,
  EigenZaak,
  Gemeente,
  Ik,
  Ingediend,
  VoorkeurVanDeApi,
} from '../../../apps/portaal/src/bff.ts';
import { TESTINWONERS } from '../../../apps/api/src/personen/adapters/testinwoners.ts';
import { ONDERWERPEN } from '../../../apps/api/src/wmo-melding/domain/verslag.ts';

// Voorbeelden voor het portaal, zoals de BFF van het portaal ze geeft. Het portaal heeft nog geen gedeelde
// voorbeelden zoals de werkplek (`apps/werkplek/src/voorbeelden/`): de componenttests (`apps/portaal/src/
// App.test.tsx`) hebben hun gegevens in de test zelf. Dit is het minimum voor één afbeelding per scherm, zo dicht
// mogelijk bij die tests: de testinwoner Kees uit de tabel van de API, met vaste datums, zonder BSN. De typen komen uit het portaal;
// de wettekst van de zeven onderwerpen uit de API (`ONDERWERPEN`, Wmo 2015 art. 2.3.2 lid 4, B-001).

export const inwoner: Ik = { gemeente: 'vlietdorp', rollen: ['inwoner'] };

export const gemeenten: Gemeente[] = [
  { id: 'vlietdorp', naam: 'Vlietdorp' },
  { id: 'heuvelstad', naam: 'Heuvelstad' },
];

const { voornamen, achternaam, geboortedatum, straat, huisnummer, postcode, woonplaats } = TESTINWONERS.kees;
export const kees: EigenGegevens = {
  voornamen,
  achternaam,
  geboortedatum,
  adres: { straat, huisnummer, postcode, woonplaats },
  herkomst: 'brp',
};

const cliëntondersteuning = {
  uitleg: 'U en uw mantelzorger kunnen gratis hulp krijgen van een cliëntondersteuner (Wmo 2015, art. 2.3.2 lid 3).',
};

/** De ontvangstbevestiging na het melden op 7 november 2026 (R-008). */
export const ingediend: Ingediend = {
  id: 'M-2',
  meldingsdatum: '2026-11-07',
  bevestiging: {
    onderzoek: {
      einddatum: '2026-12-21',
      uitleg:
        'Het onderzoek moet uiterlijk op 21 december 2026 klaar zijn: zes weken na de melding van 7 november 2026 valt op een zaterdag, daarom schuift het einde naar de eerstvolgende werkdag (Wmo 2015, art. 2.3.2; Algemene termijnenwet, art. 1).',
    },
    persoonlijkPlan: {
      totEnMet: '2026-11-16',
      uitleg:
        'U kunt een persoonlijk plan indienen, in elk geval tot en met 16 november 2026. Dat plan wordt bij het onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2).',
    },
    cliëntondersteuning,
  },
};

const onderzoekM1 = {
  einddatum: '2026-12-01',
  uitleg:
    'Het onderzoek moet uiterlijk op 1 december 2026 klaar zijn: zes weken na de melding van 20 oktober 2026 (Wmo 2015, art. 2.3.2).',
};

/** Mijn zaken: de nieuwe melding en een in behandeling, nieuwste eerst. */
export const eigenMeldingen: EigenMelding[] = [
  {
    id: ingediend.id,
    meldingsdatum: ingediend.meldingsdatum,
    status: 'nieuw',
    onderzoekstermijn: ingediend.bevestiging.onderzoek,
  },
  { id: 'M-1', meldingsdatum: '2026-10-20', status: 'in behandeling', onderzoekstermijn: onderzoekM1 },
];

/** Eén eigen melding met een verstrekt verslag: een aanvraag is nu mogelijk (R-016). */
export const zaak: EigenZaak = {
  id: 'M-1',
  meldingsdatum: '2026-10-20',
  status: 'in behandeling',
  onderzoekstermijn: onderzoekM1,
  hulpvraag: 'Synthetisch: hulp bij het huishouden',
  verslagVerstrekt: true,
  aanvragenMogelijk: { mogelijk: true, reden: 'onderzoek uitgevoerd' },
  persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: [] },
};

/** Wat de consulent deelde (R-018). */
export const documenten: EigenDocument[] = [
  {
    id: 'DOC-3',
    soort: 'offerte',
    onderwerp: 'traplift',
    mediatype: 'application/pdf',
    grootte: 122_880,
    gedeeldOp: '2026-10-30T10:00:00.000Z',
  },
];

/** Het verslag (R-014): zes onderwerpen ingevuld, d niet van toepassing, met een correctieverzoek. */
export const verslag: EigenVerslag = {
  melding: 'M-1',
  verslag: 'V-1',
  versie: 1,
  verstrektOp: '2026-10-26T09:00:00.000Z',
  onderwerpen: ONDERWERPEN.map(({ letter, wettekst }) => ({
    letter,
    wettekst,
    stand: letter === 'd' ? 'niet van toepassing' : 'ingevuld',
    inhoud: letter === 'd' ? null : `Synthetisch onderwerp ${letter}`,
    nietVanToepassingReden: letter === 'd' ? 'Geen mantelzorger' : null,
    herkomst: 'gesprek op 22 oktober 2026',
  })),
  reactie: null,
  correctieverzoeken: [
    { id: 'CV-1', versie: 1, ingediendOp: '2026-10-28T10:00:00.000Z', status: 'niet overgenomen', nieuweVersie: null },
  ],
};

/** Een correctieverzoek dat niet is overgenomen, met de uitleg (R-017). */
export const correctie: Correctie = {
  id: 'CV-1',
  melding: 'M-1',
  versie: 1,
  tekst: 'Die algemene voorziening past niet bij mij',
  ingediendOp: '2026-10-28T10:00:00.000Z',
  status: 'niet overgenomen',
  uitleg: 'Dit is een professionele afweging, geen feitelijke fout.',
  nieuweVersie: null,
};

/** De ontvangstbevestiging van M-1 als bericht (R-021). */
const berichtM1: BerichtInDeLijst = {
  id: 'B-M-1',
  melding: 'M-1',
  soort: 'ontvangstbevestiging',
  toegankelijkOp: '2026-10-20T13:00:00.000Z',
};

export const berichten: BerichtInDeLijst[] = [berichtM1];

export const bericht: Bericht = {
  ...berichtM1,
  inhoud: {
    meldingsdatum: '2026-10-20',
    onderzoek: onderzoekM1,
    persoonlijkPlan: {
      totEnMet: '2026-10-27',
      uitleg:
        'U kunt een persoonlijk plan indienen, in elk geval tot en met 27 oktober 2026. Dat plan wordt bij het onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2).',
    },
    cliëntondersteuning,
  },
};

/** Een e-mail als er een bericht klaarstaat (Awb 2:10, ADR-0031); een synthetisch adres. */
export const kennisgeving: VoorkeurVanDeApi = {
  adres: 'kees.dehoop@example.org',
  wilKennisgeving: true,
  opnieuwInstellen: false,
};

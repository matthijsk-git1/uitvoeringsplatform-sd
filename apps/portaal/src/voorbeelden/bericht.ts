import { VOORKEUR_OPNIEUW_INSTELLEN } from '../../../api/src/wmo-melding/domain/bericht';
import { berichtSchema } from '../bff';
import { ingediend } from './ingediend';
import { zaak } from './zaak';

// Eén bericht (`GET /api/portaal/berichten/:id`, R-021): de ontvangstbevestiging van een melding, of na een herstel
// het bericht om de keuze voor e-mail opnieuw in te stellen, met de tekst uit de API (KG9; ADR-0031, aanvulling
// 2026-11-14).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = berichtSchema;

export const ontvangstbevestiging = {
  id: 'B-M-1',
  melding: zaak.id,
  soort: 'ontvangstbevestiging',
  toegankelijkOp: '2026-10-20T13:00:00.000Z',
  inhoud: {
    meldingsdatum: zaak.meldingsdatum,
    onderzoek: zaak.onderzoekstermijn,
    persoonlijkPlan: {
      totEnMet: zaak.persoonlijkPlan.totEnMet,
      uitleg:
        'U kunt een persoonlijk plan indienen, in elk geval tot en met 27 oktober 2026. Dat plan wordt bij het onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2).',
    },
    cliëntondersteuning: ingediend.bevestiging.cliëntondersteuning,
  },
} as const;

export const voorkeurOpnieuwInstellen = {
  id: 'B-HERSTEL-1',
  melding: null,
  soort: 'voorkeur opnieuw instellen',
  toegankelijkOp: '2026-11-02T08:00:00.000Z',
  inhoud: { tekst: VOORKEUR_OPNIEUW_INSTELLEN.tekst },
} as const;

/** Het bericht bij versie 1 van het verslag (R-014, R-021; V-KG5): een verwijzing, zonder de onderwerpen. */
export const verslagVersie1 = {
  id: 'B-VERSLAG-1',
  melding: zaak.id,
  soort: 'verslag',
  toegankelijkOp: '2026-11-03T09:00:00.000Z',
  inhoud: { verslag: 'V-1', versie: 1, verstrektOp: '2026-11-03T09:00:00.000Z' },
  nieuwereVersie: false,
} as const;

/** Hetzelfde bericht als er intussen versie 2 is (V-KG6): het bericht blijft, het portaal zegt dat er een nieuwere is. */
export const verslagVersie1Vervangen = { ...verslagVersie1, nieuwereVersie: true } as const;

/** Het bericht bij versie 2, na een verwerkt correctieverzoek (R-017; V-KG6). */
export const verslagVersie2 = {
  id: 'B-VERSLAG-2',
  melding: zaak.id,
  soort: 'verslag',
  toegankelijkOp: '2026-11-10T14:00:00.000Z',
  inhoud: { verslag: 'V-1', versie: 2, verstrektOp: '2026-11-10T14:00:00.000Z' },
  nieuwereVersie: false,
} as const;

/** De ontvangstbevestiging van de aanvraag (R-025): wat is aangevraagd en de uiterste beslisdatum. */
export const ontvangstbevestigingAanvraag = {
  id: 'B-AANVRAAG-1',
  melding: zaak.id,
  soort: 'ontvangstbevestiging aanvraag',
  toegankelijkOp: '2026-11-17T09:15:00.000Z',
  inhoud: {
    aanvraagdatum: '2026-11-17',
    voorziening: { naam: 'hulp bij het huishouden' },
    beslistermijn: {
      einddatum: '2026-12-01',
      uitleg:
        'De gemeente beslist uiterlijk op 1 december 2026: twee weken na de aanvraag van 17 november 2026 (Wmo 2015, art. 2.3.5 lid 2).',
    },
  },
} as const;

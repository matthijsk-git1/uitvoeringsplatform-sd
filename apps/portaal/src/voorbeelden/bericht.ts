import { VOORKEUR_OPNIEUW_INSTELLEN } from '../../../api/src/wmo-melding/domain/bericht';
import { berichtSchema } from '../bff';
import { ingediend } from './ingediend';
import { zaak } from './zaak';

// Eén bericht (`GET /api/portaal/berichten/:id`, R-021): de ontvangstbevestiging van een melding, of na een herstel
// het bericht om de keuze voor e-mail opnieuw in te stellen, met de tekst uit de API (KG9; ADR-0031, aanvulling
// 2026-11-14).
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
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

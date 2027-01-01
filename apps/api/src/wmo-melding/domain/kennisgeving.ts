import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Kennisgevingstekst } from '../../kennisgeving/domain/kennisgeving.js';
import type { Berichtsoort } from './bericht.js';

// R-021 Wat de kennisgeving bij een bericht van de Wmo zegt (docs/context/wmo-melding/regels.md; ADR-0031). Wanneer en hoe ze
// wordt verstuurd, staat voor elk domein in `kennisgeving/`.

/**
 * Wat de kennisgever van een bericht weet: de soort en, bij een ontvangstbevestiging, de twee datums uit de
 * momentopname, bij een verslag het versienummer, bij de ontvangstbevestiging van een aanvraag het einde van de
 * beslistermijn, en bij een vraag om een reactie of een aanvulling de laatste dag. Niet de rest van de inhoud (dreigingsmodel KG2).
 */
export type BerichtVoorDeMail =
  | {
      readonly soort: 'ontvangstbevestiging';
      readonly onderzoekTot: Kalenderdatum;
      readonly planTot: Kalenderdatum;
    }
  | { readonly soort: 'voorkeur opnieuw instellen' }
  | { readonly soort: 'verslag'; readonly versie: number }
  | { readonly soort: 'ontvangstbevestiging aanvraag'; readonly beslissingTot: Kalenderdatum }
  | { readonly soort: 'beschikking'; readonly bezwaarTot: Kalenderdatum }
  | { readonly soort: 'aanvraag ingetrokken' }
  | { readonly soort: 'reactie gevraagd'; readonly reactieTot: Kalenderdatum }
  | { readonly soort: 'aanvulling gevraagd'; readonly aanvullenTot: Kalenderdatum }
  | { readonly soort: 'doorgestuurd' }
  | { readonly soort: 'zaak gesloten' };

const EINDE_ZONDER_BESLUIT: Kennisgevingstekst = {
  watHetIs: 'Een bericht over uw zaak bij de gemeente.',
  watHetBetekent:
    'In het bericht leest u wat de gemeente met uw melding of aanvraag doet, en wat u kunt doen als dat niet klopt.',
  termijn: null,
};

type TekstPerSoort = {
  readonly [S in Berichtsoort]: (bericht: Extract<BerichtVoorDeMail, { soort: S }>) => Kennisgevingstekst;
};

/**
 * R-021, B-007 art. 2:10 lid 2 (vanaf 2027-01-01): per soort bericht wat het is, wat het betekent en de termijn
 * (besluit 15, optie b; ADR-0031, aanvulling 2026-12-05). [P] De teksten stelt Matthijs vast. Een nieuwe soort bericht
 * krijgt pas een kennisgeving als hij hier een rij heeft (de typecheck en `kennisgeving.test.ts`).
 * - Ontvangstbevestiging: volgt R-008 en wat het portaal al toont (B-001 art. 2.3.2 lid 1 en 2; R-VB1, R-VB3: "in
 *   elk geval tot en met").
 * - Voorkeur opnieuw instellen (KG9): eigen productregel, zonder wettelijke claim, zoals het bericht zelf.
 * - Verslag (R-014, R-017): de tekst van het voorstel van 2026-12-06, vastgesteld door Matthijs op 2026-12-06. Versie 1
 *   is de schriftelijke weergave van B-001 art. 2.3.2 lid 8; daarmee is het onderzoek uitgevoerd (R-013) en kan een
 *   aanvraag (lid 9, R-016). Een latere versie ontstaat nu alleen na een verwerkt correctieverzoek (R-017). Geen termijn:
 *   art. 2.3.2 en R-015 t/m R-017 noemen geen termijn voor een handeling van de inwoner.
 * - Ontvangstbevestiging aanvraag (R-025, R-026): de gemeente beslist binnen twee weken na ontvangst (B-001 art. 2.3.5
 *   lid 2); de datum komt uit de momentopname. Geen termijn voor een handeling van de inwoner. Vastgesteld door Matthijs
 *   op 2026-12-20 (ADR-0037, aanvulling 2026-12-20).
 */
export const KENNISGEVINGSTEKST: TekstPerSoort = {
  ontvangstbevestiging: ({ onderzoekTot, planTot }) => ({
    watHetIs: 'Bevestiging dat wij uw melding voor ondersteuning hebben ontvangen.',
    watHetBetekent:
      `De gemeente onderzoekt uw situatie. Dat onderzoek is uiterlijk op ${formatteerLang(onderzoekTot)} klaar ` +
      '(Wmo 2015, art. 2.3.2 lid 1).',
    termijn:
      `U kunt een persoonlijk plan indienen, in elk geval tot en met ${formatteerLang(planTot)} ` +
      '(Wmo 2015, art. 2.3.2 lid 2).',
  }),
  'voorkeur opnieuw instellen': () => ({
    watHetIs: 'Uw keuze voor e-mail moet opnieuw worden ingesteld.',
    watHetBetekent: 'Tot u dat doet, krijgt u geen e-mail als er een nieuw bericht klaarstaat.',
    termijn: null,
  }),
  verslag: ({ versie }) =>
    versie === 1
      ? {
          watHetIs: 'Het verslag van het onderzoek naar uw situatie (Wmo 2015, art. 2.3.2 lid 8).',
          watHetBetekent:
            'Het onderzoek is daarmee uitgevoerd. U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9). ' +
            'In het verslag kunt u laten weten of het klopt, en om een correctie vragen.',
          termijn: null,
        }
      : {
          watHetIs: 'Een nieuwe versie van het verslag van het onderzoek, na uw verzoek om correctie.',
          watHetBetekent:
            'Deze versie vervangt de vorige. U kunt laten weten of deze versie klopt, en opnieuw om een correctie vragen.',
          termijn: null,
        },
  'ontvangstbevestiging aanvraag': ({ beslissingTot }) => ({
    watHetIs: 'Bevestiging dat wij uw aanvraag voor ondersteuning hebben ontvangen.',
    watHetBetekent:
      `De gemeente beslist uiterlijk op ${formatteerLang(beslissingTot)} op uw aanvraag ` +
      '(Wmo 2015, art. 2.3.5 lid 2).',
    termijn: null,
  }),
  // R-030 (tekst vastgesteld door Matthijs op 2026-12-20): dat het een beschikking is, dat bezwaar kan, zes weken en de laatste dag ([A]: de dagtekening plus 42
  // dagen, verschoven volgens Atw art. 1). Niet wat er is beslist of over welke voorziening (dreigingsmodel
  // `besluit.md` BS-I4).
  beschikking: ({ bezwaarTot }) => ({
    watHetIs: 'Een beschikking: het besluit van de gemeente op uw aanvraag voor ondersteuning.',
    watHetBetekent:
      'In het bericht leest u wat de gemeente heeft besloten. Bent u het er niet mee eens, dan kunt u bezwaar ' +
      'maken; in het bericht staat hoe.',
    termijn:
      `Bezwaar maken kan binnen zes weken na de dag waarop het besluit is bekendgemaakt: tot en met ` +
      `${formatteerLang(bezwaarTot)} (Awb, art. 6:7 en 6:8).`,
  }),
  // R-048 [P]: de mail zegt niet dat er is ingetrokken; dat leest de cliënt na het inloggen (ADR-0045).
  'aanvraag ingetrokken': () => ({
    watHetIs: 'Een bevestiging bij uw aanvraag voor ondersteuning.',
    watHetBetekent: 'In het bericht leest u wat de gemeente heeft vastgelegd. U hoeft niets te doen.',
    termijn: null,
  }),
  // R-089 [P]: de mail zegt niet dat de gemeente van plan is af te wijzen; dat leest de cliënt na het inloggen (ADR-0055).
  'reactie gevraagd': ({ reactieTot }) => ({
    watHetIs: 'Een vraag van de gemeente bij uw aanvraag voor ondersteuning.',
    watHetBetekent:
      'De gemeente wil graag uw reactie voordat zij beslist. In het bericht leest u waarover, en hoe u kunt reageren.',
    termijn: `Reageren kan tot en met ${formatteerLang(reactieTot)} (Awb, art. 4:7).`,
  }),
  // R-090 [P]: de mail zegt niet wat er ontbreekt; dat leest de cliënt na het inloggen (ADR-0055).
  'aanvulling gevraagd': ({ aanvullenTot }) => ({
    watHetIs: 'Een vraag van de gemeente bij uw aanvraag voor ondersteuning.',
    watHetBetekent:
      'De gemeente heeft nog iets van u nodig voordat zij kan beslissen. In het bericht leest u wat, hoe u het kunt geven, en wat er kan ' +
      'gebeuren als het niet komt.',
    termijn: `U kunt het geven tot en met ${formatteerLang(aanvullenTot)} (Awb, art. 4:5).`,
  }),
  // R-091 en R-092 [P]: de mail zegt niet dat de zaak is doorgestuurd of gesloten; dat leest de cliënt na het inloggen (ADR-0055).
  doorgestuurd: () => EINDE_ZONDER_BESLUIT,
  'zaak gesloten': () => EINDE_ZONDER_BESLUIT,
};

export function tekstVoor(bericht: BerichtVoorDeMail): Kennisgevingstekst {
  switch (bericht.soort) {
    case 'ontvangstbevestiging':
      return KENNISGEVINGSTEKST.ontvangstbevestiging(bericht);
    case 'voorkeur opnieuw instellen':
      return KENNISGEVINGSTEKST['voorkeur opnieuw instellen'](bericht);
    case 'verslag':
      return KENNISGEVINGSTEKST.verslag(bericht);
    case 'ontvangstbevestiging aanvraag':
      return KENNISGEVINGSTEKST['ontvangstbevestiging aanvraag'](bericht);
    case 'beschikking':
      return KENNISGEVINGSTEKST.beschikking(bericht);
    case 'aanvraag ingetrokken':
      return KENNISGEVINGSTEKST['aanvraag ingetrokken'](bericht);
    case 'reactie gevraagd':
      return KENNISGEVINGSTEKST['reactie gevraagd'](bericht);
    case 'aanvulling gevraagd':
      return KENNISGEVINGSTEKST['aanvulling gevraagd'](bericht);
    case 'doorgestuurd':
      return KENNISGEVINGSTEKST.doorgestuurd(bericht);
    case 'zaak gesloten':
      return KENNISGEVINGSTEKST['zaak gesloten'](bericht);
  }
}

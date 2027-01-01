import { schrijfAanvulbrief } from '../../../api/src/inkomen/domain/aanvulbrief';
import { kalenderdatum } from '../../../api/src/kalender/domain/kalenderdatum';
import { VOORKEUR_OPNIEUW_INSTELLEN } from '../../../api/src/wmo-melding/domain/bericht';
import {
  berichtSchema,
  bijstandsbesluittekstSchema,
  type Bijstandsbericht,
  type Jeugdbericht,
  type WmoBericht,
} from '../bff';
import { bijstandAangevraagd } from './bijstand-aangevraagd';
import { bijstandToegekend } from './bijstandsbesluit';
import { ingediend } from './ingediend';
import { jeugdhulpAangevraagd } from './jeugdhulp-aangevraagd';
import { zaak } from './zaak';

// Eén bericht (`GET /api/portaal/berichten/:id`, R-021): de ontvangstbevestiging van een melding, of na een herstel
// het bericht om de keuze voor e-mail opnieuw in te stellen, met de tekst uit de API (KG9; ADR-0031, aanvulling
// 2026-11-14).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = berichtSchema;

export const ontvangstbevestiging = {
  domein: 'wmo',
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
  domein: 'wmo',
  id: 'B-HERSTEL-1',
  melding: null,
  soort: 'voorkeur opnieuw instellen',
  toegankelijkOp: '2026-11-02T08:00:00.000Z',
  inhoud: { tekst: VOORKEUR_OPNIEUW_INSTELLEN.tekst },
} as const;

/** Het bericht bij versie 1 van het verslag (R-014, R-021; V-KG5): een verwijzing, zonder de onderwerpen. */
export const verslagVersie1 = {
  domein: 'wmo',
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
  domein: 'wmo',
  id: 'B-VERSLAG-2',
  melding: zaak.id,
  soort: 'verslag',
  toegankelijkOp: '2026-11-10T14:00:00.000Z',
  inhoud: { verslag: 'V-1', versie: 2, verstrektOp: '2026-11-10T14:00:00.000Z' },
  nieuwereVersie: false,
} as const;

/** De ontvangstbevestiging van de aanvraag (R-025): wat is aangevraagd en de uiterste beslisdatum. */
export const ontvangstbevestigingAanvraag = {
  domein: 'wmo',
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

/** De beschikking (R-030): de volledige tekst zoals ze is bekendgemaakt, zonder naam van een medewerker. */
export const beschikking = {
  domein: 'wmo',
  id: 'B-BESCHIKKING-1',
  melding: zaak.id,
  soort: 'beschikking',
  toegankelijkOp: '2026-11-24T10:00:00.000Z',
  inhoud: {
    uitkomst: 'toekenning in natura',
    dagtekening: '2026-11-24',
    aanvraagdatum: '2026-11-17',
    voorziening: { naam: 'hulp bij het huishouden' },
    besluit:
      'Op uw aanvraag van 17 november 2026 kennen wij u hulp bij het huishouden toe, in natura: 3 uur per week, van 1 december 2026 tot en met 31 mei 2027.',
    ingangsdatum: '2026-12-01',
    einddatum: '2027-05-31',
    omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
    motivering: 'Synthetische motivering: uit het onderzoek volgt dat u hulp bij het huishouden nodig heeft.',
    wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5',
    rechtsmiddelen:
      'U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij het college van burgemeester en wethouders van Vlietdorp (Awb, art. 6:7 en 3:45).',
    bezwaarTot: '2027-01-05',
    namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  },
} as const;

/** Een afwijzing (R-088): de gronden met hun artikel, en wat de gemeente vroeg. */
export const afwijzing = {
  domein: 'wmo',
  id: 'B-AFWIJZING-1',
  melding: zaak.id,
  soort: 'beschikking',
  toegankelijkOp: '2026-11-24T10:00:00.000Z',
  inhoud: {
    uitkomst: 'afwijzing',
    dagtekening: '2026-11-24',
    aanvraagdatum: '2026-11-17',
    voorziening: { naam: 'hulp bij het huishouden' },
    besluit: 'Wij wijzen uw aanvraag van 17 november 2026 voor hulp bij het huishouden af.',
    gronden: [
      {
        artikel: 'art. 2.3.5 lid 3',
        uitleg:
          'U kunt dit oplossen zonder deze ondersteuning: zelf, met hulp van mensen om u heen of met een voorziening die voor iedereen is.',
      },
      {
        artikel: 'art. 2.3.8 lid 3',
        uitleg:
          'Wij konden niet vaststellen of u recht heeft op ondersteuning, omdat u niet meewerkte aan het onderzoek. Wij vroegen u hierom op 27 oktober 2026 en 3 november 2026.',
      },
    ],
    gevraagd: 'Synthetisch: een gesprek bij u thuis.',
    motivering: 'Synthetische motivering: uw dochter doet het huishouden al een jaar en wil dat blijven doen.',
    wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5 lid 3 en art. 2.3.8 lid 3',
    rechtsmiddelen: beschikking.inhoud.rechtsmiddelen,
    bezwaarTot: '2027-01-05',
    namens: beschikking.inhoud.namens,
    mandaatbesluit: beschikking.inhoud.mandaatbesluit,
  },
} as const;

/** De inwoner kan reageren voordat de gemeente afwijst (R-089). */
export const reactieGevraagd = {
  domein: 'wmo',
  id: 'B-REACTIE-1',
  melding: zaak.id,
  soort: 'reactie gevraagd',
  toegankelijkOp: '2026-11-19T10:00:00.000Z',
  inhoud: {
    aanvraagdatum: '2026-11-17',
    voorziening: { naam: 'hulp bij het huishouden' },
    aanleiding:
      'De gemeente heeft gegevens die anders zijn dan wat u zelf vertelde. Daardoor kan het zijn dat uw aanvraag wordt afgewezen. Voordat de gemeente beslist, mag u hierop reageren (Algemene wet bestuursrecht, art. 4:7).',
    afwijking:
      'Synthetisch: u vertelde dat u alleen woont. In het register staat dat uw dochter op hetzelfde adres woont.',
    uiterlijk: '2026-11-26',
    hoe: 'Dat kan tot en met 26 november 2026: met een brief of e-mail, per telefoon of aan de balie. U kiest zelf hoe.',
    gevolg: 'Horen wij niets van u, dan beslissen wij met de gegevens die wij hebben.',
  },
} as const;

/** De gemeente vraagt om wat er nog ontbreekt (R-090). */
export const aanvullingGevraagd = {
  domein: 'wmo',
  id: 'B-AANVULLING-1',
  melding: zaak.id,
  soort: 'aanvulling gevraagd',
  toegankelijkOp: '2026-11-19T10:00:00.000Z',
  inhoud: {
    aanvraagdatum: '2026-11-17',
    voorziening: { naam: 'hulp bij het huishouden' },
    aanleiding: 'De gemeente kan nog niet op uw aanvraag beslissen. Wij missen dit van u:',
    stukken: ['Synthetisch: een offerte voor de traplift', 'Synthetisch: toestemming van uw verhuurder'],
    uiterlijk: '2026-11-26',
    hoe: 'U kunt het geven tot en met 26 november 2026: met een brief of e-mail, per telefoon of aan de balie.',
    termijn:
      'Zolang de gemeente wacht, staat de termijn om te beslissen stil. Die dagen komen erbij (Algemene wet bestuursrecht, art. 4:15).',
    gevolg:
      'Krijgen wij het niet op tijd, dan kan de gemeente besluiten uw aanvraag niet te behandelen (Algemene wet bestuursrecht, art. 4:5).',
  },
} satisfies WmoBericht;

/** Het besluit om de aanvraag niet te behandelen (R-090): wat er ontbreekt, en dat een nieuwe aanvraag kan. */
export const nietBehandeld = {
  domein: 'wmo',
  id: 'B-NIET-BEHANDELD-1',
  melding: zaak.id,
  soort: 'beschikking',
  toegankelijkOp: '2026-11-30T10:00:00.000Z',
  inhoud: {
    uitkomst: 'niet behandelen',
    dagtekening: '2026-11-30',
    aanvraagdatum: '2026-11-17',
    voorziening: { naam: 'hulp bij het huishouden' },
    besluit:
      'Wij behandelen uw aanvraag van 17 november 2026 voor hulp bij het huishouden niet, omdat wij niet alles hebben wat daarvoor nodig is.',
    ontbreekt: ['Synthetisch: toestemming van uw verhuurder'],
    gevraagdOp: '2026-11-19',
    uiterlijk: '2026-11-26',
    nieuweAanvraag: 'U kunt opnieuw een aanvraag doen. Dan telt de dag van uw nieuwe aanvraag.',
    motivering: 'Synthetisch: zonder toestemming van de verhuurder kunnen wij niet bepalen of een traplift kan.',
    wettelijkVoorschrift: 'Algemene wet bestuursrecht, art. 4:5',
    rechtsmiddelen: beschikking.inhoud.rechtsmiddelen,
    bezwaarTot: '2027-01-11',
    namens: beschikking.inhoud.namens,
    mandaatbesluit: beschikking.inhoud.mandaatbesluit,
  },
} satisfies WmoBericht;

/** De bevestiging dat de aanvraag is ingetrokken (R-048 van wmo-aanvraag). */
export const aanvraagIngetrokken = {
  domein: 'wmo',
  id: 'B-INGETROKKEN-1',
  melding: zaak.id,
  soort: 'aanvraag ingetrokken',
  toegankelijkOp: '2026-11-23T10:00:00.000Z',
  inhoud: {
    aanvraagdatum: '2026-11-17',
    voorziening: { naam: 'hulp bij het huishouden' },
    ingetrokkenOp: '2026-11-20',
    weg: 'telefoon',
    gevolg: 'De gemeente stopt met het behandelen van uw aanvraag. U krijgt er geen besluit over.',
    daarna:
      'Klopt dit niet? Neem dan contact op met de gemeente. Wilt u later toch ondersteuning, dan kunt u een nieuwe melding doen.',
  },
} as const;

/** De gemeente stuurde de melding door naar een andere gemeente (R-091). */
export const meldingDoorgestuurd = {
  domein: 'wmo',
  id: 'B-DOORGESTUURD-1',
  melding: zaak.id,
  soort: 'doorgestuurd',
  toegankelijkOp: '2026-11-20T10:00:00.000Z',
  inhoud: {
    betreft: 'melding',
    ontvangenOp: zaak.meldingsdatum,
    naar: 'Gemeente Heuvelstad',
    doorgestuurdOp: '2026-11-19',
    reden: 'U woont sinds 1 november in Heuvelstad. Die gemeente gaat over uw ondersteuning.',
    gevolg:
      'Wij stuurden alleen uw melding door, niet de rest van uw gegevens. Onze gemeente behandelt uw melding niet verder. U krijgt er van ons geen besluit over.',
    daarna:
      'Klopt dit niet, of bent u het er niet mee eens? Neem dan contact op met onze gemeente. Wilt u toch ondersteuning van onze gemeente, dan kunt u een nieuwe melding doen.',
  },
} as const;

/** De gemeente sloot de zaak omdat er na het onderzoek geen aanvraag kwam (R-092). */
export const zaakGesloten = {
  domein: 'wmo',
  id: 'B-GESLOTEN-1',
  melding: zaak.id,
  soort: 'zaak gesloten',
  toegankelijkOp: '2027-01-11T10:00:00.000Z',
  inhoud: {
    betreft: 'melding',
    ontvangenOp: zaak.meldingsdatum,
    geslotenOp: '2027-01-11',
    reden: 'Het onderzoek naar uw situatie is klaar. U deed daarna binnen zes weken geen aanvraag.',
    gevolg: 'De gemeente doet niets meer met deze melding. U krijgt er geen besluit over.',
    daarna:
      'Wilt u toch ondersteuning? Dan kunt u nog steeds een aanvraag doen. U hoeft niet opnieuw te melden. Klopt dit niet? Neem dan contact op met de gemeente. Wij kunnen uw zaak weer openen.',
  },
} as const;

/** De ontvangstbevestiging van een aanvraag voor jeugdhulp (R-037 van jeugd). */
export const jeugdontvangstbevestiging: Jeugdbericht = {
  domein: 'jeugd',
  id: 'JB-1',
  aanvraag: jeugdhulpAangevraagd.id,
  soort: 'ontvangstbevestiging',
  toegankelijkOp: '2026-11-16T10:20:00.000Z',
  inhoud: jeugdhulpAangevraagd.ontvangstbevestiging,
};

/** Het besluit op die aanvraag (R-043 van jeugd): de volledige tekst zoals ze is bekendgemaakt. */
export const jeugdbesluit: Jeugdbericht = {
  domein: 'jeugd',
  id: 'JB-2',
  aanvraag: jeugdhulpAangevraagd.id,
  soort: 'besluit',
  toegankelijkOp: '2026-12-14T10:00:00.000Z',
  inhoud: {
    dagtekening: '2026-12-14',
    aanvraagdatum: '2026-11-16',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kyona Synthetisch',
    aanbieder: 'Jeugdhulp De Linde (synthetisch)',
    besluit:
      'Op uw aanvraag van 16 november 2026 kennen wij ambulante jeugdhulp toe voor Kyona Synthetisch, in natura: 2 uur per week, van 4 januari 2027 tot en met 2 juli 2027, door Jeugdhulp De Linde (synthetisch).',
    ingangsdatum: '2027-01-04',
    einddatum: '2027-07-02',
    omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    motivering: 'Synthetische motivering: uit het onderzoek volgt dat ambulante hulp nodig is.',
    wettelijkVoorschrift: 'Jeugdwet, art. 2.3',
    rechtsmiddelen:
      'U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij het college van burgemeester en wethouders van Vlietdorp (Awb, art. 6:7 en 3:45).',
    bezwaarTot: '2027-01-25',
    namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  },
};

/** Een afwijzing van een aanvraag voor jeugdhulp (R-093 van jeugd): de gronden, ook met het artikel uit de verordening. */
export const jeugdafwijzing = {
  domein: 'jeugd',
  id: 'JB-4',
  aanvraag: jeugdhulpAangevraagd.id,
  soort: 'besluit',
  toegankelijkOp: '2026-12-14T10:00:00.000Z',
  inhoud: {
    uitkomst: 'afwijzing',
    dagtekening: '2026-12-14',
    aanvraagdatum: '2026-11-16',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kyona Synthetisch',
    besluit: 'Wij wijzen uw aanvraag van 16 november 2026 om ambulante jeugdhulp voor Kyona Synthetisch af.',
    gronden: [
      {
        artikel: 'art. 2.3 lid 1, en Verordening jeugdhulp Vlietdorp 2026 (synthetisch), art. 5',
        uitleg: 'Uw gezin kan dit oplossen zonder jeugdhulp van de gemeente: zelf, of met hulp van mensen om u heen.',
      },
      {
        artikel: 'art. 8.1.2 lid 3',
        uitleg:
          'Wij konden niet vaststellen of uw kind jeugdhulp nodig heeft, omdat er niet is meegewerkt aan ons onderzoek. Wij vroegen hierom op 23 november 2026 en 30 november 2026.',
      },
    ],
    gevraagd: 'Synthetisch: een gesprek met u en uw kind samen.',
    motivering: 'Synthetische motivering: school biedt al begeleiding en er is familie die helpt.',
    wettelijkVoorschrift:
      'Jeugdwet, art. 2.3 lid 1 en art. 8.1.2 lid 3; Verordening jeugdhulp Vlietdorp 2026 (synthetisch), art. 5',
    rechtsmiddelen:
      'U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij het college van burgemeester en wethouders van Vlietdorp (Awb, art. 6:7 en 3:45).',
    bezwaarTot: '2027-01-25',
    namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  },
} as const satisfies Jeugdbericht;

/** De ouder kan reageren voordat de gemeente afwijst (R-094 van jeugd). */
export const jeugdreactieGevraagd = {
  domein: 'jeugd',
  id: 'JB-5',
  aanvraag: jeugdhulpAangevraagd.id,
  soort: 'reactie gevraagd',
  toegankelijkOp: '2026-11-30T10:00:00.000Z',
  inhoud: {
    aanvraagdatum: '2026-11-16',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kyona Synthetisch',
    aanleiding: reactieGevraagd.inhoud.aanleiding,
    afwijking: 'Synthetisch: u vertelde dat school niet helpt. School schrijft dat er elke dag een begeleider is.',
    uiterlijk: '2026-12-07',
    hoe: 'Dat kan tot en met 7 december 2026: met een brief of e-mail, per telefoon of aan de balie. U kiest zelf hoe.',
    gevolg: reactieGevraagd.inhoud.gevolg,
  },
} as const satisfies Jeugdbericht;

/** De gemeente vraagt de ouder om wat er nog ontbreekt (R-094 van jeugd). */
export const jeugdaanvullingGevraagd = {
  domein: 'jeugd',
  id: 'JB-6',
  aanvraag: jeugdhulpAangevraagd.id,
  soort: 'aanvulling gevraagd',
  toegankelijkOp: '2026-11-23T10:00:00.000Z',
  inhoud: {
    ...aanvullingGevraagd.inhoud,
    aanvraagdatum: '2026-11-16',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kyona Synthetisch',
    stukken: ['Synthetisch: het laatste verslag van school'],
    uiterlijk: '2026-12-07',
    hoe: 'U kunt het geven tot en met 7 december 2026: met een brief of e-mail, per telefoon of aan de balie.',
  },
} satisfies Jeugdbericht;

/** Het besluit om de aanvraag voor jeugdhulp niet te behandelen (R-094 van jeugd). */
export const jeugdhulpNietBehandeld = {
  domein: 'jeugd',
  id: 'JB-7',
  aanvraag: jeugdhulpAangevraagd.id,
  soort: 'besluit',
  toegankelijkOp: '2026-12-14T10:00:00.000Z',
  inhoud: {
    uitkomst: 'niet behandelen',
    dagtekening: '2026-12-14',
    aanvraagdatum: '2026-11-16',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kyona Synthetisch',
    besluit:
      'Wij behandelen uw aanvraag van 16 november 2026 om ambulante jeugdhulp voor Kyona Synthetisch niet, omdat wij niet alles hebben wat daarvoor nodig is.',
    ontbreekt: ['Synthetisch: het laatste verslag van school'],
    gevraagdOp: '2026-11-23',
    uiterlijk: '2026-12-07',
    nieuweAanvraag: nietBehandeld.inhoud.nieuweAanvraag,
    motivering: 'Synthetisch: zonder dit verslag kunnen wij niet bepalen welke hulp past.',
    wettelijkVoorschrift: nietBehandeld.inhoud.wettelijkVoorschrift,
    rechtsmiddelen: jeugdafwijzing.inhoud.rechtsmiddelen,
    bezwaarTot: '2027-01-25',
    namens: jeugdafwijzing.inhoud.namens,
    mandaatbesluit: jeugdafwijzing.inhoud.mandaatbesluit,
  },
} satisfies Jeugdbericht;

/** De gemeente stuurde de aanvraag voor jeugdhulp door naar een andere gemeente (R-095 van jeugd). */
export const jeugdaanvraagDoorgestuurd = {
  domein: 'jeugd',
  id: 'JB-DOORGESTUURD-1',
  aanvraag: jeugdhulpAangevraagd.id,
  soort: 'doorgestuurd',
  toegankelijkOp: '2026-11-20T10:00:00.000Z',
  inhoud: {
    aanvraagdatum: '2026-11-16',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kyona Synthetisch',
    naar: 'Gemeente Heuvelstad',
    doorgestuurdOp: '2026-11-19',
    reden: 'Uw kind woont sinds 1 november in Heuvelstad. Die gemeente gaat over de jeugdhulp.',
    gevolg:
      'Wij stuurden alleen uw aanvraag door, niet de rest van de gegevens. Onze gemeente behandelt uw aanvraag niet verder. U krijgt er van ons geen besluit over.',
    daarna:
      'Klopt dit niet, of bent u het er niet mee eens? Neem dan contact op met onze gemeente. Wilt u toch jeugdhulp van onze gemeente, dan kunt u opnieuw een aanvraag doen.',
  },
} as const;

/** De gemeente sloot de zaak als dubbel (R-096 van jeugd); deze ouder vroeg de andere zaak ook zelf aan. */
export const jeugdzaakGesloten = {
  domein: 'jeugd',
  id: 'JB-GESLOTEN-1',
  aanvraag: jeugdhulpAangevraagd.id,
  soort: 'zaak gesloten',
  toegankelijkOp: '2026-11-23T10:00:00.000Z',
  inhoud: {
    aanvraagdatum: '2026-11-16',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kyona Synthetisch',
    geslotenOp: '2026-11-23',
    reden: 'U vroeg deze jeugdhulp ook aan in de zaak met zaaknummer 2026-000019. Met die aanvraag gaan wij verder.',
    gevolg: 'De gemeente doet niets meer met deze aanvraag. U krijgt er geen besluit over.',
    daarna: 'Klopt dit niet? Neem dan contact op met de gemeente. Wij kunnen uw zaak weer openen.',
  },
} as const;

/** De bevestiging dat de aanvraag voor jeugdhulp is ingetrokken (R-049 van jeugd). */
export const jeugdaanvraagIngetrokken: Jeugdbericht = {
  domein: 'jeugd',
  id: 'JB-3',
  aanvraag: jeugdhulpAangevraagd.id,
  soort: 'aanvraag ingetrokken',
  toegankelijkOp: '2026-11-30T10:00:00.000Z',
  inhoud: {
    aanvraagdatum: '2026-11-16',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kyona Synthetisch',
    ingetrokkenOp: '2026-11-27',
    weg: 'telefoon',
    gevolg: 'De gemeente stopt met het behandelen van uw aanvraag. U krijgt er geen besluit over.',
    daarna:
      'Klopt dit niet? Neem dan contact op met de gemeente. Wilt u later toch jeugdhulp, dan kunt u opnieuw een aanvraag doen.',
  },
};

/** De ontvangstbevestiging van een aanvraag voor bijzondere bijstand (R-060 van inkomen). */
export const bijstandsontvangstbevestiging: Bijstandsbericht = {
  domein: 'inkomen',
  id: 'IB-1',
  aanvraag: bijstandAangevraagd.id,
  soort: 'ontvangstbevestiging',
  toegankelijkOp: '2027-02-08T10:20:00.000Z',
  inhoud: bijstandAangevraagd.ontvangstbevestiging,
};

const { gevraagdOp, uiterlijk, stukken, uitleg } = schrijfAanvulbrief(
  {
    stukken: ['besluit van de Raad', 'bewijs van inkomen'],
    gevraagdOp: kalenderdatum('2027-02-15'),
    uiterlijk: kalenderdatum('2027-03-01'),
  },
  kalenderdatum(bijstandAangevraagd.ontvangstbevestiging.datumVanOntvangst),
);

/** De gemeente vraagt om stukken (R-063 van inkomen): welke, tot en met wanneer, en wat er gebeurt als ze niet komen. */
export const bijstandsaanvullingGevraagd: Bijstandsbericht = {
  domein: 'inkomen',
  id: 'IB-2',
  aanvraag: bijstandAangevraagd.id,
  soort: 'aanvulling gevraagd',
  toegankelijkOp: '2027-02-15T09:00:00.000Z',
  inhoud: { gevraagdOp, uiterlijk, stukken: [...stukken], uitleg: [...uitleg] },
};

/** Het besluit over bijzondere bijstand, met de berekening (R-068 van inkomen). */
export const bijstandsbesluit: Bijstandsbericht = {
  domein: 'inkomen',
  id: 'IB-3',
  aanvraag: bijstandAangevraagd.id,
  soort: 'besluit',
  toegankelijkOp: '2027-02-22T10:00:00.000Z',
  // Zonder het kanaal en de dag: die staan alleen bij de aanvraag.
  inhoud: bijstandsbesluittekstSchema.parse(bijstandToegekend),
};

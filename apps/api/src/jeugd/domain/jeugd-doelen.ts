import type { Doelomschrijving } from '../../autorisatie/domain/doelomschrijving.js';

// R-005 en R-041 De doelen van Jeugd, en welke rol ze mag gebruiken (docs/context/jeugd/regels.md; ADR-0042, optie 3A).

export const JEUGD_DOELEN = [
  {
    code: 'jeugdhulp aanvragen',
    domein: 'jeugd',
    grondslag: 'B-024, art. 7.4.0 lid 1, voor art. 2.3; B-007, art. 4:1',
    omschrijving: 'Een ouder vraagt jeugdhulp aan voor een kind over wie hij het gezag heeft.',
  },
  {
    code: 'jeugd zaak volgen',
    domein: 'jeugd',
    // [Q] Of een portaal vooraf mag vragen over welke kinderen iemand gezag heeft: de privacy officer toetst (R-037).
    grondslag: 'B-020, art. 15; B-058, art. 5 lid 4',
    omschrijving: 'Een ouder ziet de kinderen voor wie hij mag handelen, en hun aanvragen.',
  },
  {
    code: 'jeugdhulp beoordelen',
    domein: 'jeugd',
    grondslag: 'B-024, art. 7.4.0 lid 1, voor art. 2.3',
    omschrijving: 'De jeugdconsulent behandelt een aanvraag jeugdhulp die aan hem is toegewezen.',
  },
  {
    code: 'jeugd werk verdelen',
    domein: 'jeugd',
    // [Q] Zelfde open vraag als bij `werk verdelen` van de Wmo: onder welke grondslag het verdelen valt.
    grondslag: 'Eigen productregel (R-041 van jeugd; JB3)',
    omschrijving: 'De jeugdteamleider ziet de aanvragen van het eigen team zonder de inhoud, en wijst ze toe.',
  },
  {
    code: 'jeugdbesluit nemen',
    domein: 'jeugd',
    grondslag: 'B-007, art. 3:41, 3:46 en 10:3; B-024, art. 2.3',
    omschrijving: 'De jeugdbesluitvormer stelt een aangeboden besluit vast en maakt het bekend.',
  },
  {
    code: 'jeugdhulp laten leveren',
    domein: 'jeugd',
    // [Q] Of dit genoeg is om gegevens aan de aanbieder te verstrekken: de privacy officer toetst (R-044).
    grondslag: 'B-024, art. 7.4.0 lid 1 onder a en c; B-060, art. 6c.1',
    omschrijving: 'De gemeente geeft de aanbieder wat hij nodig heeft om de toegekende jeugdhulp te leveren.',
  },
  {
    code: 'verzoek om jeugdhulp ontvangen',
    domein: 'jeugd',
    grondslag: 'B-024, art. 2.6 lid 1 onder e en art. 7.4.0',
    omschrijving:
      'De gemeente ontvangt een verzoek van een aanbieder na een verwijzing, antwoordt erop en maakt er een zaak van.',
  },
] as const satisfies readonly Doelomschrijving[];

type JeugdDoel = (typeof JEUGD_DOELEN)[number]['code'];

/** De doelen van Jeugd per rol. */
export const JEUGD_DOELEN_PER_ROL = {
  inwoner: ['jeugdhulp aanvragen', 'jeugd zaak volgen'],
  jeugdconsulent: ['jeugdhulp beoordelen'],
  jeugdteamleider: ['jeugd werk verdelen'],
  jeugdbesluitvormer: ['jeugdbesluit nemen'],
  systeem: ['jeugdhulp laten leveren', 'verzoek om jeugdhulp ontvangen'],
} as const satisfies Readonly<Record<string, readonly JeugdDoel[]>>;

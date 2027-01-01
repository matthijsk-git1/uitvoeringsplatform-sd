import { type Beschikkingbrief, beschikkingbriefSchema } from '../bff/besluit';
import { afwijzing, nietBehandelen, vastgesteldTeVersturen } from './beschikking';

// De brief met een vastgestelde beschikking (`POST /api/meldingen/:id/beschikking/brief`, R-030). Alleen synthetisch. Elke
// andere export dan `schema` is een voorbeeld.

export const schema = beschikkingbriefSchema;

const { aanvraag, vast } = vastgesteldTeVersturen;

const gedeeld = {
  aanvraag: aanvraag.id,
  zaaknummer: vastgesteldTeVersturen.zaaknummer,
  aan: 'Marieke Synthetisch',
  sjabloonversie: vast.sjabloonversie,
  dagtekening: '2026-11-24',
  aanvraagdatum: aanvraag.aanvraagdatum,
  voorziening: aanvraag.voorziening,
  motivering: 'Synthetisch: uit het onderzoek blijkt dat u het huis niet zelf kunt schoonhouden.',
  wettelijkVoorschrift: vast.wettelijkVoorschrift,
  rechtsmiddelen: vast.rechtsmiddelen,
  namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
  mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  verslag: vast.verslag,
};

export const beschikkingBrief: Beschikkingbrief = {
  ...gedeeld,
  uitkomst: 'toekenning in natura',
  besluit:
    'Op uw aanvraag van 17 november 2026 kennen wij u hulp bij het huishouden toe, in natura: 3 uur per week, van 7 december 2026 tot en met 6 december 2027.',
  ingangsdatum: '2026-12-07',
  einddatum: '2027-12-06',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
};

/** Een afwijzing (R-088): de gronden met hun artikel, en wat de gemeente vroeg. */
export const afwijzingsBrief: Beschikkingbrief = {
  ...gedeeld,
  sjabloonversie: afwijzing.vast.sjabloonversie,
  uitkomst: 'afwijzing',
  besluit: 'Wij wijzen uw aanvraag van 17 november 2026 voor hulp bij het huishouden af.',
  motivering: 'Synthetisch: uw dochter doet het huishouden al een jaar en wil dat blijven doen.',
  wettelijkVoorschrift: afwijzing.vast.wettelijkVoorschrift,
  gronden: [
    {
      grond: 'eigen mogelijkheden',
      artikel: 'art. 2.3.5 lid 3',
      uitleg:
        'U kunt dit oplossen zonder deze ondersteuning: zelf, met hulp van mensen om u heen of met een voorziening die voor iedereen is.',
    },
    {
      grond: 'werkt niet mee',
      artikel: 'art. 2.3.8 lid 3',
      uitleg:
        'Wij konden niet vaststellen of u recht heeft op ondersteuning, omdat u niet meewerkte aan het onderzoek. Wij vroegen u hierom op 27 oktober 2026 en 3 november 2026.',
    },
  ],
  gevraagd: 'Synthetisch: een gesprek bij u thuis.',
};

/** De gemeente behandelt de aanvraag niet (R-090): wat er ontbreekt, en dat een nieuwe aanvraag kan. */
export const nietBehandelenBrief: Beschikkingbrief = {
  ...gedeeld,
  sjabloonversie: nietBehandelen.vast.sjabloonversie,
  uitkomst: 'niet behandelen',
  besluit:
    'Wij behandelen uw aanvraag van 17 november 2026 voor hulp bij het huishouden niet, omdat wij niet alles hebben wat daarvoor nodig is.',
  motivering: 'Synthetisch: zonder toestemming van de verhuurder kunnen wij niet bepalen of een traplift kan.',
  wettelijkVoorschrift: nietBehandelen.vast.wettelijkVoorschrift,
  ontbreekt: ['Synthetisch: toestemming van uw verhuurder'],
  gevraagdOp: '2026-11-19',
  uiterlijk: '2026-11-26',
  nieuweAanvraag: 'U kunt opnieuw een aanvraag doen. Dan telt de dag van uw nieuwe aanvraag.',
};

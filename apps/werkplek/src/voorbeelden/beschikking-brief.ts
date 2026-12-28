import { type Beschikkingbrief, beschikkingbriefSchema } from '../bff/besluit';
import { vastgesteldTeVersturen } from './beschikking';

// De brief met een vastgestelde beschikking (`POST /api/meldingen/:id/beschikking/brief`, R-030). Alleen synthetisch. Elke
// andere export dan `schema` is een voorbeeld.

export const schema = beschikkingbriefSchema;

const { aanvraag, vast } = vastgesteldTeVersturen;

export const beschikkingBrief: Beschikkingbrief = {
  aanvraag: aanvraag.id,
  zaaknummer: vastgesteldTeVersturen.zaaknummer,
  aan: 'Marieke Synthetisch',
  sjabloonversie: vast.sjabloonversie,
  dagtekening: '2026-11-24',
  aanvraagdatum: aanvraag.aanvraagdatum,
  voorziening: aanvraag.voorziening,
  uitkomst: vast.uitkomst,
  besluit:
    'Op uw aanvraag van 17 november 2026 kennen wij u hulp bij het huishouden toe, in natura: 3 uur per week, van 7 december 2026 tot en met 6 december 2027.',
  ingangsdatum: '2026-12-07',
  einddatum: '2027-12-06',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
  motivering: 'Synthetisch: uit het onderzoek blijkt dat u het huis niet zelf kunt schoonhouden.',
  wettelijkVoorschrift: vast.wettelijkVoorschrift,
  rechtsmiddelen: vast.rechtsmiddelen,
  namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
  mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  verslag: vast.verslag,
};

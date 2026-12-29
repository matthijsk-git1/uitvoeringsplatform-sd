import type { Controle } from './bff/controles';

// De controles op een besluit en een melding, in woorden (R-078): wat er geldt als ze aan staat en als ze uit staat, en wat aanzetten doet met wat
// er al loopt.

export const CONTROLE: Record<Controle, { titel: string; aan: string; uit: string; lopend: string }> = {
  toets: {
    titel: 'Toets bij de Wmo',
    aan: 'Een collega toetst elk besluit van de Wmo vóór het vaststellen.',
    uit: 'Een besluit van de Wmo gaat zonder toets van een collega naar wie het vaststelt.',
    // Hoeveel besluiten er vervallen, telt de API.
    lopend: '',
  },
  'andere-vaststeller': {
    titel: 'Vaststellen door een ander bij de Wmo',
    aan: 'Wie een besluit van de Wmo voorbereidde, mag het niet zelf vaststellen.',
    uit: 'Wie een besluit van de Wmo voorbereidde, mag het ook zelf vaststellen.',
    lopend: 'Dat geldt ook voor besluiten die dan al klaarliggen.',
  },
  'alleen-voor-jezelf': {
    titel: 'Alleen voor jezelf melden',
    aan: 'Een inwoner mag in het portaal alleen voor zichzelf melden.',
    uit: 'Een inwoner mag in het portaal ook voor iemand anders melden.',
    lopend: 'Meldingen die al voor iemand anders zijn gedaan, blijven staan.',
  },
};

export const aanOfUit = (aan: boolean): string => (aan ? 'Aan' : 'Uit');

import type { Controle } from './bff/voorstellen';

// De controles op een besluit en een melding, in woorden (R-078): wat er geldt als ze aan staat en als ze uit staat, wat aanzetten doet met wat er
// al loopt, en wat er bij uitzetten bij hoort (R-079).

export const CONTROLE: Record<Controle, { titel: string; aan: string; uit: string; lopend: string; bijUit: string }> = {
  toets: {
    titel: 'Toets bij de Wmo',
    aan: 'Een collega toetst elk besluit van de Wmo vóór het vaststellen.',
    uit: 'Een besluit van de Wmo gaat zonder toets van een collega naar wie het vaststelt.',
    // Hoeveel besluiten er vervallen, telt de API.
    lopend: '',
    bijUit: '',
  },
  'andere-vaststeller': {
    titel: 'Vaststellen door een ander bij de Wmo',
    aan: 'Wie een besluit van de Wmo voorbereidde, mag het niet zelf vaststellen.',
    uit: 'Wie een besluit van de Wmo voorbereidde, mag het ook zelf vaststellen.',
    lopend: 'Dat geldt ook voor besluiten die dan al klaarliggen.',
    bijUit: 'Dat geldt ook voor besluiten die dan al klaarliggen.',
  },
  'alleen-voor-jezelf': {
    titel: 'Alleen voor jezelf melden',
    aan: 'Een inwoner mag alleen voor zichzelf melden.',
    uit: 'Een inwoner mag ook voor iemand anders melden.',
    lopend: 'Meldingen die al voor iemand anders zijn gedaan, blijven staan.',
    bijUit: 'Het systeem toetst niet of iemand voor een ander mag melden.',
  },
};

export const aanOfUit = (aan: boolean): string => (aan ? 'Aan' : 'Uit');

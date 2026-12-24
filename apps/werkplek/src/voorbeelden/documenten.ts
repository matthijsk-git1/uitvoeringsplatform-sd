import { type Document, documentSchema } from '../bff/documenten';

// Voorbeelden van één document bij melding M-1 (W5; R-018, R-020), zoals de API het geeft in de lijst
// (`GET /api/meldingen/:id/documenten`), na het toevoegen en na het vrijgeven. Alleen synthetisch, met vaste
// tijdstippen; de omschrijvingen noemen geen persoon. De componenttests en het schermenboek lezen dezelfde
// voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = documentSchema;

/** Een offerte van een externe partij, nog niet vrijgegeven (GC-067). */
export const offerte: Document = {
  id: 'DOC-1',
  melding: 'M-1',
  soort: 'offerte',
  herkomst: 'externe partij',
  onderwerp: 'Synthetisch: offerte traplift',
  mediatype: 'application/pdf',
  grootte: 245_760,
  toegevoegdOp: '2026-10-19T10:00:00.000Z',
  zichtbaarVoorDeInwoner: 'nee',
};

/** Een medisch advies, vrijgegeven aan de inwoner. */
export const medischAdvies: Document = {
  id: 'DOC-2',
  melding: 'M-1',
  soort: 'medisch advies',
  herkomst: 'externe partij',
  onderwerp: 'Synthetisch: advies over de trap naar de voordeur',
  mediatype: 'application/pdf',
  grootte: 1_572_864,
  toegevoegdOp: '2026-10-26T14:30:00.000Z',
  zichtbaarVoorDeInwoner: 'ja',
};

/** Het persoonlijk plan van de inwoner, ingediend in het portaal (R-020), met de omschrijving die de API geeft. */
export const persoonlijkPlan: Document = {
  id: 'DOC-3',
  melding: 'M-1',
  soort: 'persoonlijk plan',
  herkomst: 'inwoner',
  onderwerp: 'persoonlijk plan',
  mediatype: 'image/jpeg',
  grootte: 819_200,
  toegevoegdOp: '2026-10-21T08:05:00.000Z',
  zichtbaarVoorDeInwoner: 'nee',
};

/** Een foto die de consulent zelf toevoegde, net na het toevoegen. */
export const fotoVanDeConsulent: Document = {
  id: 'DOC-4',
  melding: 'M-1',
  soort: 'overig',
  herkomst: 'consulent',
  onderwerp: 'Synthetisch: foto van de drempel bij de achterdeur',
  mediatype: 'image/png',
  grootte: 524,
  toegevoegdOp: '2026-11-16T09:12:00.000Z',
  zichtbaarVoorDeInwoner: 'nee',
};

/**
 * De offerte zoals de lijst haar geeft bij een afgehandelde zaak (GC-177): met de categorie, de grondslag en de vroegste
 * dag van vernietigen van de zaak (R-034 van archief).
 */
export const offerteMetBewaring: Document = {
  ...offerte,
  bewaring: {
    categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
    grondslag: 'Wmo 2015 art. 5.3.4',
    vroegsteDagVanVernietigen: '2042-02-15',
  },
};

/** De offerte in de lijst bij een zaak die nog loopt: geen categorie (GC-176). */
export const offerteZonderCategorie: Document = { ...offerte, bewaring: null };

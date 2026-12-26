// Staat er bij Inkomen nog iets van deze persoon? (R-071 in docs/context/inkomen/regels.md; ADR-0042, optie 4A.) Zonder dit zou het vernietigen
// van de laatste zaak van de Wmo of Jeugd een inwoner verwijderen die Inkomen nog kent. Nog geen tabel van Inkomen verwijst naar een persoon. De
// eerste die dat doet (stap I4), hoort hieronder: `vernietigen.integratie.test.ts` legt de lijst naast de database.

/** Elke kolom van Inkomen die naar een persoon verwijst. */
export const INKOMEN_VERWIJZINGEN_NAAR_PERSOON = [] as const;

export const inkomenKentPersoon = async (): Promise<boolean> => false;

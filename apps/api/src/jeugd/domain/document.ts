// R-042 Een document bij de aanvraag (docs/context/jeugd/regels.md): een stuk dat voor de beoordeling nodig is. B-024 art. 2.7
// lid 1 [F] noemt zo nodig overleg met de school. De lijst zelf is een eigen productregel [P]: alleen een soort, geen vrije
// omschrijving, want die zou gegevens over het kind dragen die nergens voor nodig zijn (B-020 art. 5 lid 1 onder c).
// De inhoud toetst `documentinhoud/domain/inhoud.ts`, voor elk domein hetzelfde.

export const JEUGDDOCUMENTSOORTEN = [
  'informatie van school',
  'verslag van een hulpverlener',
  'stuk van de ouder',
  'ander stuk',
] as const;

export type Jeugddocumentsoort = (typeof JEUGDDOCUMENTSOORTEN)[number];

export const jeugddocumentsoort = (waarde: string): Jeugddocumentsoort | undefined =>
  JEUGDDOCUMENTSOORTEN.find((s) => s === waarde);

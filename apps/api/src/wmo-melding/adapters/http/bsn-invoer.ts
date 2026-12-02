import { z } from 'zod';
import { isBsn } from '../../../personen/domain/koppelen.js';

/**
 * Een BSN in de body van een verzoek: negen cijfers die de elfproef halen (R-006; B-033, B-034). Iets anders is een
 * fout in de invoer: 400 met de vaste melding van de route, zonder de waarde terug (ADR-0024 P4). De vorm zegt niets
 * over de persoon: of de gemeente of de BRP het nummer kent, beslist de use case (422).
 */
export const bsnInvoer = z.string().refine(isBsn);

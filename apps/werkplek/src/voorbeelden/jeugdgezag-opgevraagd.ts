import { type JeugdgezagOpgevraagd, jeugdgezagOpgevraagdSchema } from '../bff/jeugdverwijzing';

// Het antwoord op het opvragen van het gezag na een verwijzing (`POST /api/jeugd/aanvragen/:id/gezag`, R-114 van jeugd). Elke andere export dan
// `schema` is een voorbeeld.

export const schema = jeugdgezagOpgevraagdSchema;

export const gezagVastgesteld: JeugdgezagOpgevraagd = { id: 'JA-1', uitkomst: 'vastgesteld' };
export const gezagNietVastgesteld: JeugdgezagOpgevraagd = { id: 'JA-1', uitkomst: 'niet vastgesteld' };
export const gezagsbronZwijgt: JeugdgezagOpgevraagd = { id: 'JA-1', uitkomst: 'bron niet bereikbaar' };

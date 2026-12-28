import type { OpenKennisgevingenLezer } from './teamwerkvoorraad-bekijken.js';

/** Voor tests die niet over het signaal gaan: elke kennisgeving is afgerond. */
export const geenOpenKennisgevingen: OpenKennisgevingenLezer = { openKennisgevingen: async () => [] };

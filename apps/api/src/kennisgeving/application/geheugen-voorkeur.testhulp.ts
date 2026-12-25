import type { Kennisgevingvoorkeur } from '../domain/voorkeur.js';
import type { Voorkeuropslag } from './eerste-voorkeur.js';

/** De voorkeuren voor een kennisgeving in het geheugen, voor de unittests van elk domein met berichten. */
export type OpgeslagenVoorkeur = Kennisgevingvoorkeur & { readonly persoon: string; readonly tijdstip: string };

export const voorkeurInHetGeheugen = (voorkeuren: OpgeslagenVoorkeur[]): Omit<Voorkeuropslag, 'schrijfAudit'> => ({
  voorkeur: async (persoon) => voorkeuren.filter((v) => v.persoon === persoon).at(-1),
  vergrendelVoorkeur: async () => {},
  voegVoorkeurToe: async (persoon, voorkeur, tijdstip) => void voorkeuren.push({ persoon, ...voorkeur, tijdstip }),
});

/** Zoals de adapter: het adres dat op het tijdstip van ontvangst is vastgelegd. */
export const adresVanInzending = (
  voorkeuren: readonly OpgeslagenVoorkeur[],
  persoon: string,
  ontvangenOp: string,
): string | undefined =>
  voorkeuren.find((v) => v.persoon === persoon && v.tijdstip === ontvangenOp)?.adres ?? undefined;

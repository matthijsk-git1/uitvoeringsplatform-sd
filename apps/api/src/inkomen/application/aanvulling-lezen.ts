import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Aanvulbrief, schrijfAanvulbrief } from '../domain/aanvulbrief.js';
import { type Aanvulling, standVanDeAanvulling, type StandVanDeAanvulling } from '../domain/aanvulling.js';
import type { EigenAanvraag } from './eigen-aanvraag.js';
import type { Inkomenswerkopslag } from './inkomenswerkopslag.js';

// R-063 Waar de consulent om vroeg, en wat ervan binnen is (docs/context/inkomen/regels.md). Alleen lezen: vragen doet `bijstand-aanvullen.ts`.

export interface AanvullingVoorDeConsulent extends Pick<StandVanDeAanvulling, 'stand' | 'stukken'> {
  readonly gevraagdOp: Kalenderdatum;
  readonly uiterlijk: Kalenderdatum;
  /** Staat de brief in het portaal, of stuurt de consulent haar per post? */
  readonly viaPortaal: boolean;
  readonly brief: Aanvulbrief;
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const AANVULLING_VELDEN = [
  'gevraagdOp',
  'uiterlijk',
  'stand',
  'stukken',
  'viaPortaal',
  'brief',
] as const satisfies readonly (keyof AanvullingVoorDeConsulent)[];

export const toonAanvulling = (
  aanvraag: Pick<EigenAanvraag, 'datumVanOntvangst' | 'instemmingPortaalOp'>,
  aanvulling: Aanvulling,
  vandaag: Kalenderdatum,
): AanvullingVoorDeConsulent => {
  const { stand, stukken } = standVanDeAanvulling(aanvulling, vandaag);
  return {
    gevraagdOp: aanvulling.verzoek.gevraagdOp,
    uiterlijk: aanvulling.verzoek.uiterlijk,
    stand,
    stukken,
    // Wie later instemde, kreeg deze brief nog per post.
    viaPortaal: aanvraag.instemmingPortaalOp !== null && aanvraag.instemmingPortaalOp <= aanvulling.verzoek.tijdstip,
    brief: schrijfAanvulbrief(aanvulling.verzoek, aanvraag.datumVanOntvangst),
  };
};

export const leesAanvulling = async (
  opslag: Pick<Inkomenswerkopslag, 'aanvullingen'>,
  aanvraag: string,
): Promise<Aanvulling | undefined> => (await opslag.aanvullingen([aanvraag])).get(aanvraag);

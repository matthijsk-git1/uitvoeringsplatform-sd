import { type Reactie, type Reactieverzoek, isReactieOpen } from '../../afwijzen/domain/reactieverzoek.js';
import type { Uitstel } from '../../afwijzen/domain/uitstel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bekendmakingskanaal } from '../domain/besluit.js';
import type { GesteldeVraag } from '../domain/reactievraag.js';
import type { Jeugdwerkopslag, VastgelegdReactieverzoek } from './jeugdwerkopslag.js';

// R-094 De vragen om een reactie, zoals de consulent en de jeugdbesluitvormer ze zien (docs/context/jeugd/regels.md).

/** Kon de consulent de brief openen nadat hij het vroeg, en voordat de termijn voorbij was? Dat staat in de toetsen (R-039). */
export async function gesteldeVragen(
  opslag: Pick<Jeugdwerkopslag, 'reactieverzoeken' | 'toetsenBijHandelingen'>,
  aanvraag: string,
): Promise<readonly (VastgelegdReactieverzoek & GesteldeVraag)[]> {
  const vragen = await opslag.reactieverzoeken(aanvraag);
  if (vragen.length === 0) return [];
  const geopend = (await opslag.toetsenBijHandelingen(aanvraag))
    .filter((t) => t.handeling === 'reactiebrief openen' && t.uitkomst === 'bevoegd')
    .map((t) => t.tijdstip);
  return vragen.map((vraag) => ({
    ...vraag,
    verstuurd:
      vraag.kanaal === 'portaal' ||
      geopend.some((op) => Date.parse(op) >= Date.parse(vraag.tijdstip) && dagInNederland(op) <= vraag.uiterlijk),
  }));
}

/** Zonder wie het vroeg. */
export interface ReactieverzoekInBesluit extends Reactieverzoek {
  readonly kanaal: Bekendmakingskanaal;
  /** Kan de ouder nog reageren, en deed hij dat nog niet? */
  readonly open: boolean;
  /** Is de vraag de deur uit? Bij een brief: kon de consulent haar op tijd openen? */
  readonly verstuurd: boolean;
  readonly reactie: Reactie | null;
}

/** Vaste velden, ook genest (ADR-0024 P6). */
export const REACTIEVERZOEK_VELDEN = {
  verzoek: ['afwijking', 'gevraagdOp', 'uiterlijk', 'kanaal', 'open', 'verstuurd', 'reactie'],
  reactie: ['gereageerdOp', 'weg', 'inhoud'],
} as const satisfies {
  readonly verzoek: readonly (keyof ReactieverzoekInBesluit)[];
  readonly reactie: readonly (keyof Reactie)[];
};

export const omTeTonen = (vragen: readonly GesteldeVraag[], vandaag: Kalenderdatum): ReactieverzoekInBesluit[] =>
  vragen.map((v) => ({
    afwijking: v.afwijking,
    gevraagdOp: v.gevraagdOp,
    uiterlijk: v.uiterlijk,
    kanaal: v.kanaal,
    open: isReactieOpen(v, vandaag),
    verstuurd: v.verstuurd,
    reactie: v.reactie && {
      gereageerdOp: v.reactie.gereageerdOp,
      weg: v.reactie.weg,
      inhoud: v.reactie.inhoud,
    },
  }));

export const UITSTEL_VELDEN = [
  'ingestemdOp',
  'weg',
  'eersteDag',
  'laatsteDag',
] as const satisfies readonly (keyof Uitstel)[];

export const uitstelOmTeTonen = (uitstel: readonly Uitstel[]): Uitstel[] =>
  uitstel.map(({ ingestemdOp, weg, eersteDag, laatsteDag }) => ({ ingestemdOp, weg, eersteDag, laatsteDag }));

import type { TermijnstatusBeslistermijn } from '../../wmo-aanvraag/domain/termijnstatus-beslistermijn.js';
import { binnenDeTabel, BuitenFeestdagentabel, uitlegBuitenDeTabel } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { standVanDeAanvulling } from '../../afwijzen/domain/aanvulling.js';
import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import { bepaalLopendeTermijn, looptBeslistermijn, type NaamLopendeTermijn } from '../domain/lopende-termijn.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';
import { bepaalOnderzoekstermijn } from '../domain/onderzoekstermijn.js';
import { isKlaar, type Toonstatus, toonstatus } from '../domain/status.js';
import { ONDERZOEK_UITGEVOERD, type Termijnstatus, uitgevoerdOpPeildatum } from '../domain/termijnstatus.js';
import { wachtOp, type WachtOp } from '../domain/wacht-op.js';
import { sorteerWerkvoorraad } from '../domain/werkvoorraad-volgorde.js';
import type { MeldingGegevens } from './poorten.js';

/**
 * Een melding zoals de consulent hem ziet: de termijn die nu loopt met haar naam (R-027), haar uiterste datum (R-001
 * of R-026), de termijnstatus (R-002 of R-027) en de status (R-004).
 */
export interface WerkvoorraadRegel {
  /** Voor het adres van het scherm. Wat de medewerker leest, is het zaaknummer. */
  readonly id: string;
  /** Het nummer van de zaak, zoals de inwoner het ook ziet (R-051). */
  readonly zaaknummer: string;
  readonly meldingsdatum: Kalenderdatum;
  readonly status: Toonstatus;
  /** Welke termijn nu loopt: zonder aanvraag de onderzoekstermijn, met een aanvraag de beslistermijn (R-027). */
  readonly termijn: NaamLopendeTermijn;
  /** Het einde van de lopende termijn; null als de feestdagentabel het jaar niet dekt (ADR-0015), of als de beslistermijn stilstaat (`staat stil`). */
  readonly einddatum: Kalenderdatum | null;
  readonly termijnstatus: Termijnstatus | TermijnstatusBeslistermijn | null;
  readonly resterendeDagen: number | null;
  readonly uitleg: string;
}

/**
 * Vaste velden van een regel in de werkvoorraad van de consulent (ADR-0024 P6, aanvulling 2026-12-03). `regelVoor`
 * kiest ze zelf uit de melding; een test bewaakt dat er geen veld bij komt.
 */
export const WERKVOORRAAD_VELDEN = [
  'id',
  'zaaknummer',
  'meldingsdatum',
  'status',
  'termijn',
  'einddatum',
  'termijnstatus',
  'resterendeDagen',
  'uitleg',
] as const satisfies readonly (keyof WerkvoorraadRegel)[];

/** Het einde van de onderzoekstermijn (R-001), of null als de feestdagentabel het jaar niet dekt (ADR-0015). */
export function eindeOnderzoekstermijn(meldingsdatum: Kalenderdatum): Kalenderdatum | null {
  return binnenDeTabel(
    () => bepaalOnderzoekstermijn(meldingsdatum).einddatum,
    () => null,
  );
}

/** Wat een regel zegt als er geen termijn meer loopt. */
export const GEEN_TERMIJN_MEER = { einddatum: null, termijnstatus: null, resterendeDagen: null } as const;

export function regelVoor(
  melding: MeldingGegevens,
  peildatum: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): WerkvoorraadRegel {
  const meldingsdatum = kalenderdatum(melding.meldingsdatum);
  // R-013: de dag van de eerste verstrekking in Nederlandse tijd, zoals de meldingsdatum (besluit B4).
  const onderzoekUitgevoerdOp =
    melding.eersteVerstrekking === undefined || melding.eersteVerstrekking === null
      ? null
      : meldingsdatumUit(melding.eersteVerstrekking);
  const termijnen = {
    meldingsdatum,
    onderzoekUitgevoerdOp,
    aanvraagdatum:
      melding.aanvraagdatum === undefined || melding.aanvraagdatum === null
        ? null
        : kalenderdatum(melding.aanvraagdatum),
    uitstel: melding.uitstel,
    aanvulling: melding.aanvulling,
  };
  const vast = { id: melding.id, zaaknummer: melding.zaaknummer, meldingsdatum, status: toonstatus(melding) };
  if (melding.gesloten === true) {
    return {
      ...vast,
      termijn: looptBeslistermijn(termijnen, peildatum) ? 'beslistermijn' : 'onderzoekstermijn',
      ...GEEN_TERMIJN_MEER,
      uitleg: 'De zaak is gesloten: er loopt geen termijn.',
    };
  }
  try {
    const lopend = bepaalLopendeTermijn(termijnen, peildatum, grenzen);
    return {
      ...vast,
      termijn: lopend.termijn,
      einddatum: lopend.einddatum,
      termijnstatus: lopend.status,
      resterendeDagen: lopend.resterendeDagen,
      uitleg: lopend.uitleg,
    };
  } catch (fout) {
    if (!(fout instanceof BuitenFeestdagentabel)) throw fout;
    const beslistermijn = looptBeslistermijn(termijnen, peildatum);
    // Een uitgevoerd onderzoek heeft het einde van de termijn niet nodig (besluit 9, concept V-TS1).
    const uitgevoerd = !beslistermijn && uitgevoerdOpPeildatum(onderzoekUitgevoerdOp, peildatum);
    return {
      ...vast,
      termijn: beslistermijn ? 'beslistermijn' : 'onderzoekstermijn',
      einddatum: null,
      termijnstatus: uitgevoerd ? ONDERZOEK_UITGEVOERD.status : null,
      resterendeDagen: null,
      uitleg: uitlegBuitenDeTabel(fout),
    };
  }
}

/** Wie nu aan zet is (R-004): de stand van nu, los van de peildatum. */
export const wachtOpBij = (melding: MeldingGegevens, vandaag: Kalenderdatum): WachtOp =>
  wachtOp({
    toegewezen: melding.toegewezenAan !== null,
    openTaak: melding.openTaak === true || (melding.openTaken ?? []).length > 0,
    verslagVerstrekt: (melding.eersteVerstrekking ?? null) !== null,
    aanvraag: (melding.aanvraagdatum ?? null) !== null,
    besluitWachtOp: melding.besluitWachtOp ?? null,
    wachtOpAanvulling:
      melding.aanvulling !== undefined && standVanDeAanvulling(melding.aanvulling, vandaag).stand === 'wacht',
  });

const opMeldingsdatumEnId = <T extends WerkvoorraadRegel>(a: T, b: T): number =>
  a.meldingsdatum < b.meldingsdatum
    ? -1
    : a.meldingsdatum > b.meldingsdatum
      ? 1
      : a.id < b.id
        ? -1
        : a.id > b.id
          ? 1
          : 0;

/** R-003: met een einddatum op volgorde van de termijn, dan zonder einddatum (ADR-0015). */
function opTermijn<T extends WerkvoorraadRegel>(regels: readonly T[]): T[] {
  const metEinde = regels.filter((r): r is T & { einddatum: Kalenderdatum } => r.einddatum !== null);
  const zonderEinde = regels.filter((r) => r.einddatum === null);
  return [...sorteerWerkvoorraad(metEinde), ...[...zonderEinde].sort(opMeldingsdatumEnId)];
}

/**
 * R-003. Eerst de meldingen waarvan het onderzoek nog loopt, dan die met een uitgevoerd onderzoek, elk op volgorde van
 * de termijn [P] (voorstel bij besluit 9, concept V-TS2): bovenaan wat nog binnen de termijn moet.
 */
export function sorteer<T extends WerkvoorraadRegel>(regels: readonly T[]): T[] {
  const uitgevoerd = (r: T) => r.termijnstatus === ONDERZOEK_UITGEVOERD.status;
  // Een afgeronde of gesloten zaak (alleen in de teamwerkvoorraad, met een open taak; ADR-0038, optie 6A) heeft geen termijn
  // meer en komt na alles wat nog loopt.
  const afgerond = (r: T) => isKlaar(r.status);
  return [
    ...opTermijn(regels.filter((r) => !uitgevoerd(r) && !afgerond(r))),
    ...opTermijn(regels.filter((r) => uitgevoerd(r) && !afgerond(r))),
    ...opTermijn(regels.filter(afgerond)),
  ];
}

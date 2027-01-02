import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { naamVan } from '../../personen/domain/naam.js';
import type { SoortOntvanger } from '../../zaakeinde/domain/doorsturen.js';
import { type Bekendmakingskanaal, redenVoorBevoegdheid } from '../domain/besluit.js';
import { naamVanVoorziening } from '../domain/voorziening.js';
import {
  bevestigJeugddoorsturing,
  bevestigJeugdsluiting,
  type Jeugddoorstuurbevestiging,
  type Jeugdsluitbevestiging,
  type Jeugdsluitreden,
  JEUGDSLUITREDENEN,
  redenNietDoorsturen,
  type RedenNietDoorsturen,
} from '../domain/zaakeinde.js';
import { leesBesluit, redenNietMeerTeWijzigen } from './besluitstukken.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  werkAanAanvraagVanOuder,
} from './eigen-aanvraag.js';
import { gezagOnderSlot, type Toets, vraagGezag } from './gezag-vragen.js';
import { nummerVoorDeOuder } from './jeugdzaak-sluiten.js';
import { auditregelVanMedewerker, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';
import { overDeAanvraag } from './werk-aan-zaakeinde.js';
import { jeugdzaakkopVan, type MetJeugdzaakkop } from './zaakkop.js';

// Wat de jeugdconsulent ziet bij doorsturen en sluiten (R-095 en R-096 in docs/context/jeugd/regels.md): hoe de zaak eindigde, elke keer sluiten en
// heropenen met wie en wanneer, en wat er nu kan. En de brief voor wie geen bericht in het portaal kreeg, met elke keer een toets van het gezag.

const OPENEN = 'eindebrief openen';

/** Waarom het nu niet kan. */
export type WaaromNiet =
  | 'nog niet opgepakt'
  | 'besluit aangeboden'
  | 'al vastgesteld'
  | 'al bekendgemaakt'
  | 'ingetrokken'
  | 'doorgestuurd'
  | 'zaak gesloten';

interface VastgelegdInBeeld {
  /** De dag van vastleggen. */
  readonly vastgelegdOp: Kalenderdatum;
  /** De weergavenaam van wie het vastlegde, of null als de gemeente haar niet kent. */
  readonly door: string | null;
  /** Null als er niets naar de ouder ging. */
  readonly kanaal: Bekendmakingskanaal | null;
}

export interface JeugddoorsturingInBeeld extends VastgelegdInBeeld {
  readonly soort: SoortOntvanger;
  readonly naar: string;
  readonly doorgestuurdOp: Kalenderdatum;
  readonly reden: string;
}

export interface JeugdsluithandelingInBeeld extends VastgelegdInBeeld {
  readonly handeling: 'gesloten' | 'heropend';
  /** Alleen bij `gesloten`. */
  readonly reden: Jeugdsluitreden | null;
  /** Het zaaknummer van de zaak die doorloopt, bij `dubbel`. */
  readonly andereZaak: string | null;
}

export interface JeugdzaakeindeInBeeld {
  readonly zaaknummer: string;
  readonly voorziening: string;
  readonly ontvangenOp: Kalenderdatum;
  readonly doorsturing: JeugddoorsturingInBeeld | null;
  /** De oudste eerst. */
  readonly verloop: readonly JeugdsluithandelingInBeeld[];
  /** Null als doorsturen kan. */
  readonly doorsturenKanNiet: WaaromNiet | null;
  /** Waarom doorsturen naar een andere gemeente nu niet kan (R-047), of null. Naar een andere instantie kan het dan wel. */
  readonly andereGemeenteKanNiet: RedenNietDoorsturen | null;
  /** Null als sluiten kan. */
  readonly sluitenKanNiet: WaaromNiet | null;
  readonly heropenenKan: boolean;
  /** Leeg als sluiten niet kan. */
  readonly sluitredenen: readonly Jeugdsluitreden[];
}

/** Vaste velden, ook genest; een test bewaakt ze. */
export const JEUGDZAAKEINDE_VELDEN = {
  antwoord: [
    'zaaknummer',
    'voorziening',
    'ontvangenOp',
    'doorsturing',
    'verloop',
    'doorsturenKanNiet',
    'andereGemeenteKanNiet',
    'sluitenKanNiet',
    'heropenenKan',
    'sluitredenen',
    'zaakkop',
  ] as const satisfies readonly (keyof (JeugdzaakeindeInBeeld & MetJeugdzaakkop))[],
  doorsturing: [
    'soort',
    'naar',
    'doorgestuurdOp',
    'reden',
    'vastgelegdOp',
    'door',
    'kanaal',
  ] as const satisfies readonly (keyof JeugddoorsturingInBeeld)[],
  verloop: [
    'handeling',
    'vastgelegdOp',
    'door',
    'reden',
    'andereZaak',
    'kanaal',
  ] as const satisfies readonly (keyof JeugdsluithandelingInBeeld)[],
} as const;

/** De brief om af te drukken: precies één van beide. Zonder adres, zoals de brief met een besluit (JG-I5). */
export interface Jeugdeindebrief {
  readonly zaaknummer: string;
  /** De naam van de ouder die aanvroeg. */
  readonly aan: string;
  readonly doorsturing: Jeugddoorstuurbevestiging | null;
  readonly sluiting: Jeugdsluitbevestiging | null;
}

export const JEUGDEINDEBRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  'doorsturing',
  'sluiting',
] as const satisfies readonly (keyof Jeugdeindebrief)[];

export class JeugdzaakeindeInzien {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly toets: Pick<KinderenToetsen, 'vanDeAanvrager'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async inzien(consulent: Jeugdmedewerker, id: string): Promise<JeugdzaakeindeInBeeld & MetJeugdzaakkop> {
    const vandaag = dagInNederland(this.nu());
    const einde = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const aanvraag = await eigenAanvraag(opslag, consulent, id);
      const handeling = aanvraag === undefined ? 'raadplegen geweigerd' : 'raadplegen';
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN));
      return aanvraag && this.#toon(opslag, aanvraag, vandaag);
    });
    if (einde === undefined) throw new JeugdaanvraagNietGevonden();
    return einde;
  }

  async #toon(
    opslag: Jeugdwerkopslag,
    aanvraag: EigenAanvraag,
    vandaag: Kalenderdatum,
  ): Promise<JeugdzaakeindeInBeeld & MetJeugdzaakkop> {
    const { stand } = await leesBesluit(opslag, aanvraag, vandaag);
    // De redenen van deze functie zijn precies die van `WaaromNiet`.
    const vast = redenNietMeerTeWijzigen(stand) as WaaromNiet | null;
    const nietOpgepakt = aanvraag.toewijzing.opgepakt ? null : ('nog niet opgepakt' as const);
    const sluitenKanNiet = vast ?? nietOpgepakt;
    const woonplaats = await opslag.laatsteWoonplaats(aanvraag.id);
    return {
      zaaknummer: aanvraag.zaaknummer,
      voorziening: naamVanVoorziening(aanvraag.voorziening),
      ontvangenOp: aanvraag.datumVanOntvangst,
      doorsturing: await doorsturingInBeeld(opslag, aanvraag.id),
      verloop: await verloopInBeeld(opslag, aanvraag.id),
      doorsturenKanNiet: sluitenKanNiet ?? (stand === 'wacht op vaststellen' ? 'besluit aangeboden' : null),
      andereGemeenteKanNiet: redenNietDoorsturen('andere gemeente', woonplaats?.uitkomst),
      sluitenKanNiet,
      heropenenKan: aanvraag.geslotenZonderBesluit !== null,
      sluitredenen: sluitenKanNiet === null ? JEUGDSLUITREDENEN : [],
      zaakkop: await jeugdzaakkopVan(opslag, aanvraag, vandaag),
    };
  }

  /** De brief voor wie geen bericht in het portaal kreeg; zo vaak als nodig, zolang de ouder bevoegd is. 409 als er geen brief bij hoort. */
  async openBrief(consulent: Jeugdmedewerker, id: string): Promise<Jeugdeindebrief> {
    const kan: Toets<Briefinhoud> = async (opslag, aanvraag) => {
      const inhoud = await briefinhoud(opslag, aanvraag);
      return inhoud === undefined
        ? { weigering: new JeugdstandPastNiet('niet in deze stand') }
        : { klaar: { doorsturing: null, sluiting: null, ...inhoud } };
    };
    const aanvrager = await vraagGezag(
      this.transacties,
      this.toets,
      consulent,
      id,
      { handeling: OPENEN, tijdstip: this.nu() },
      kan,
    );
    return werkAanAanvraagVanOuder(this.transacties, consulent, id, OPENEN, async (opslag, aanvraag) => {
      const mag = await kan(opslag, aanvraag);
      if ('weigering' in mag) return mag;
      const reden = redenVoorBevoegdheid(await gezagOnderSlot(opslag, aanvraag, aanvrager));
      if (reden !== null) return { weigering: new JeugdinvoerGeweigerd(reden) };
      const aan = naamVan(await opslag.wieIs(aanvraag.aanvrager));
      return { klaar: { zaaknummer: aanvraag.zaaknummer, aan, ...mag.klaar } };
    });
  }
}

type Briefinhoud = Pick<Jeugdeindebrief, 'doorsturing' | 'sluiting'>;

/** De tekst zoals ze op de dag van vastleggen was, of undefined als er geen brief hoort te gaan. */
async function briefinhoud(
  opslag: Jeugdwerkopslag,
  aanvraag: EigenAanvraag,
): Promise<Partial<Briefinhoud> | undefined> {
  const doorsturing = await opslag.doorsturing(aanvraag.id);
  if (doorsturing !== undefined) {
    if (doorsturing.kanaal !== 'post') return undefined;
    const dag = dagInNederland(doorsturing.op);
    return { doorsturing: bevestigJeugddoorsturing(doorsturing, await overDeAanvraag(opslag, aanvraag, dag), dag) };
  }
  const laatste = (await opslag.sluithandelingen(aanvraag.id)).at(-1);
  if (laatste?.handeling !== 'gesloten' || laatste.kanaal !== 'post') return undefined;
  const geslotenOp = dagInNederland(laatste.op);
  const over = await overDeAanvraag(opslag, aanvraag, geslotenOp);
  return { sluiting: bevestigJeugdsluiting({ geslotenOp, andereZaak: nummerVoorDeOuder(laatste.andereZaak) }, over) };
}

async function doorsturingInBeeld(opslag: Jeugdwerkopslag, id: string): Promise<JeugddoorsturingInBeeld | null> {
  const d = await opslag.doorsturing(id);
  if (d === undefined) return null;
  const { soort, naar, doorgestuurdOp, reden, kanaal } = d;
  return {
    ...{ soort, naar, doorgestuurdOp, reden },
    vastgelegdOp: dagInNederland(d.op),
    door: await opslag.naamVanMedewerker(d.door),
    kanaal,
  };
}

async function verloopInBeeld(opslag: Jeugdwerkopslag, id: string): Promise<JeugdsluithandelingInBeeld[]> {
  const verloop: JeugdsluithandelingInBeeld[] = [];
  for (const h of await opslag.sluithandelingen(id)) {
    const gesloten = h.handeling === 'gesloten' ? h : null;
    verloop.push({
      handeling: h.handeling,
      vastgelegdOp: dagInNederland(h.op),
      door: await opslag.naamVanMedewerker(h.door),
      reden: gesloten?.reden ?? null,
      andereZaak: gesloten?.andereZaak?.zaaknummer ?? null,
      kanaal: gesloten?.kanaal ?? null,
    });
  }
  return verloop;
}

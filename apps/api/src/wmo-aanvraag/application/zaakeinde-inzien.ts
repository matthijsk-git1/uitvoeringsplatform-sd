import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { naamVan } from '../../personen/domain/naam.js';
import type { CliëntVanDeZaak } from '../../wmo-melding/application/client-van-de-zaak.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import type { MetZaakkop } from '../../wmo-melding/application/zaakkop.js';
import type { SoortOntvanger } from '../../zaakeinde/domain/doorsturen.js';
import { geenAanvraagVanaf, type Sluiting, type Sluitreden, sluitredenenBij } from '../../zaakeinde/domain/sluiten.js';
import type { Bekendmakingskanaal } from '../domain/beschikking.js';
import {
  type Betreft,
  bevestigDoorsturing,
  bevestigSluiting,
  type Doorstuurbevestiging,
  type Sluitbevestiging,
} from '../domain/zaakeinde.js';
import type { Beschikkingopslag, Beschikkingtransacties } from './beschikkingopslag.js';
import { StandVeranderd } from './dossier.js';
import { kanAanvragenOp, nietMeerTeBeëindigen, werkAanZaakeinde, type Zaakstand } from './werk-aan-zaakeinde.js';
import { cliëntVanDeZaak, zaakkopBij } from './zaak-tonen.js';

// Wat de consulent ziet bij doorsturen en sluiten (R-091, R-092): hoe de zaak eindigde, elke keer sluiten en heropenen met wie en wanneer, en wat er nu
// kan. En de brief voor wie geen bericht in het portaal kreeg. Met de toegang en de auditregel van `werk-aan-zaakeinde.ts`.

export interface DoorsturingInBeeld {
  readonly soort: SoortOntvanger;
  readonly naar: string;
  readonly doorgestuurdOp: Kalenderdatum;
  readonly reden: string;
  /** De dag van vastleggen. */
  readonly vastgelegdOp: Kalenderdatum;
  /** De weergavenaam van wie het vastlegde, of null. */
  readonly door: string | null;
  readonly kanaal: Bekendmakingskanaal;
}

export interface SluithandelingInBeeld {
  readonly handeling: 'gesloten' | 'heropend';
  readonly dag: Kalenderdatum;
  /** De weergavenaam, of null als de gemeente haar niet kent of als de inwoner de zaak met een aanvraag opende. */
  readonly door: string | null;
  /** Alleen bij `gesloten`. */
  readonly reden: Sluitreden | null;
  readonly latenWeten: Sluiting['latenWeten'];
  readonly andereZaak: string | null;
  /** Null bij `heropend` en bij `overleden`: dan krijgt de cliënt niets. */
  readonly kanaal: Bekendmakingskanaal | null;
  /** Alleen bij `heropend`: de zaak ging open doordat er alsnog een aanvraag kwam. */
  readonly bijAanvraag: boolean;
}

export type WaaromNiet =
  'ingetrokken' | 'al vastgesteld' | 'al bekendgemaakt' | 'doorgestuurd' | 'zaak gesloten' | 'besluit aangeboden';

export interface ZaakeindeInBeeld {
  readonly zaaknummer: string;
  readonly cliënt: CliëntVanDeZaak | null;
  /** Waar het over gaat, en de dag waarop de gemeente dat ontving. */
  readonly betreft: Betreft;
  readonly ontvangenOp: Kalenderdatum;
  readonly doorsturing: DoorsturingInBeeld | null;
  /** De oudste eerst. */
  readonly verloop: readonly SluithandelingInBeeld[];
  /** Null als doorsturen kan. */
  readonly doorsturenKanNiet: WaaromNiet | null;
  /** Null als sluiten kan. */
  readonly sluitenKanNiet: WaaromNiet | null;
  readonly heropenenKan: boolean;
  /** De redenen die bij deze zaak horen; leeg als sluiten niet kan. */
  readonly sluitredenen: readonly Sluitreden[];
  /** De eerste dag voor `geen aanvraag gedaan`; null zonder verslag of met een aanvraag. */
  readonly geenAanvraagVanaf: Kalenderdatum | null;
}

/** Vaste velden, ook genest; een test bewaakt ze. */
export const ZAAKEINDE_VELDEN = {
  antwoord: [
    'zaaknummer',
    'cliënt',
    'betreft',
    'ontvangenOp',
    'doorsturing',
    'verloop',
    'doorsturenKanNiet',
    'sluitenKanNiet',
    'heropenenKan',
    'sluitredenen',
    'geenAanvraagVanaf',
    'zaakkop',
  ] as const satisfies readonly (keyof (ZaakeindeInBeeld & MetZaakkop))[],
  doorsturing: [
    'soort',
    'naar',
    'doorgestuurdOp',
    'reden',
    'vastgelegdOp',
    'door',
    'kanaal',
  ] as const satisfies readonly (keyof DoorsturingInBeeld)[],
  verloop: [
    'handeling',
    'dag',
    'door',
    'reden',
    'latenWeten',
    'andereZaak',
    'kanaal',
    'bijAanvraag',
  ] as const satisfies readonly (keyof SluithandelingInBeeld)[],
} as const;

/** De brief om af te drukken: precies één van beide. Zonder adres, zoals de brief met een besluit: [Q] in R-030. */
export interface Eindebrief {
  readonly zaaknummer: string;
  /** De naam van de cliënt. */
  readonly aan: string;
  readonly doorsturing: Doorstuurbevestiging | null;
  readonly sluiting: Sluitbevestiging | null;
}

export const EINDEBRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  'doorsturing',
  'sluiting',
] as const satisfies readonly (keyof Eindebrief)[];

export class ZaakeindeInzien {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  inzien(
    medewerker: Medewerker,
    melding: string,
    peildatum: Kalenderdatum = dagInNederland(this.nu()),
  ): Promise<ZaakeindeInBeeld & MetZaakkop> {
    const vandaag = dagInNederland(this.nu());
    return werkAanZaakeinde(this.transacties, medewerker, melding, 'raadplegen', vandaag, async (opslag, stand) => ({
      klaar: {
        zaaknummer: stand.melding.zaaknummer,
        cliënt: await cliëntVanDeZaak(opslag, melding),
        betreft: stand.aanvraag === undefined ? 'melding' : 'aanvraag',
        ontvangenOp: stand.aanvraag?.aanvraagdatum ?? kalenderdatum(stand.melding.meldingsdatum),
        doorsturing: await doorsturingInBeeld(opslag, melding),
        verloop: await verloopInBeeld(opslag, melding),
        ...watKan(stand),
        zaakkop: await zaakkopBij(opslag, stand.melding, stand.aanvraag, peildatum),
      },
    }));
  }

  /** De brief voor wie geen bericht in het portaal kreeg; zo vaak als nodig. 409 als er niets te sturen is, zoals na een overlijden. */
  openBrief(medewerker: Medewerker, melding: string): Promise<Eindebrief> {
    const vandaag = dagInNederland(this.nu());
    return werkAanZaakeinde(this.transacties, medewerker, melding, 'brief openen', vandaag, async (opslag, stand) => {
      const inhoud = await briefinhoud(opslag, stand);
      if (inhoud === undefined) return { weigering: new StandVeranderd('niet in deze stand') };
      return {
        klaar: {
          zaaknummer: stand.melding.zaaknummer,
          aan: naamVan(await opslag.wieIs(stand.cliënt)),
          doorsturing: null,
          sluiting: null,
          ...inhoud,
        },
      };
    });
  }
}

/** De tekst zoals ze op de dag van vastleggen was, of undefined als er geen brief hoort te gaan. */
async function briefinhoud(
  opslag: Beschikkingopslag,
  stand: Zaakstand,
): Promise<Pick<Eindebrief, 'doorsturing'> | Pick<Eindebrief, 'sluiting'> | undefined> {
  const { id } = stand.melding;
  const feiten = (op: string) => ({
    dagtekening: dagInNederland(op),
    meldingsdatum: kalenderdatum(stand.melding.meldingsdatum),
    aanvraagdatum: stand.aanvraag?.aanvraagdatum ?? null,
  });
  if (stand.einde?.soort === 'doorgestuurd') {
    const doorsturing = await opslag.doorsturing(id);
    if (doorsturing === undefined || (await opslag.heeftEindebericht(id, 'doorgestuurd', doorsturing.op))) return;
    return { doorsturing: bevestigDoorsturing(doorsturing, feiten(doorsturing.op)) };
  }
  const laatste = (await opslag.sluithandelingen(id)).at(-1);
  if (laatste?.handeling !== 'gesloten' || laatste.sluiting.reden === 'overleden') return;
  if (await opslag.heeftEindebericht(id, 'zaak gesloten', laatste.op)) return;
  const dag = dagInNederland(laatste.op);
  return {
    sluiting: bevestigSluiting(laatste.sluiting, { ...feiten(laatste.op), kanAanvragen: kanAanvragenOp(stand, dag) }),
  };
}

function watKan(stand: Zaakstand) {
  const vast = (nietMeerTeBeëindigen(stand)?.reden ?? null) as WaaromNiet | null;
  const heeftAanvraag = stand.aanvraag !== undefined;
  return {
    doorsturenKanNiet: vast ?? (stand.besluitAangeboden ? ('besluit aangeboden' as const) : null),
    sluitenKanNiet: vast,
    heropenenKan: stand.einde?.soort === 'gesloten',
    sluitredenen: vast === null ? sluitredenenBij(heeftAanvraag) : [],
    geenAanvraagVanaf:
      heeftAanvraag || stand.laatsteVerslagOp === null ? null : geenAanvraagVanaf(stand.laatsteVerslagOp),
  };
}

async function doorsturingInBeeld(opslag: Beschikkingopslag, melding: string): Promise<DoorsturingInBeeld | null> {
  const d = await opslag.doorsturing(melding);
  if (d === undefined) return null;
  return {
    soort: d.soort,
    naar: d.naar,
    doorgestuurdOp: d.doorgestuurdOp,
    reden: d.reden,
    vastgelegdOp: dagInNederland(d.op),
    door: await opslag.naamVanMedewerker(d.door),
    kanaal: (await opslag.heeftEindebericht(melding, 'doorgestuurd', d.op)) ? 'portaal' : 'post',
  };
}

async function verloopInBeeld(opslag: Beschikkingopslag, melding: string): Promise<SluithandelingInBeeld[]> {
  const verloop: SluithandelingInBeeld[] = [];
  for (const h of await opslag.sluithandelingen(melding)) {
    const vast = { dag: dagInNederland(h.op), door: await opslag.naamVanMedewerker(h.door) };
    if (h.handeling === 'heropend') {
      const leeg = { reden: null, latenWeten: null, andereZaak: null, kanaal: null };
      verloop.push({ handeling: 'heropend', ...vast, ...leeg, bijAanvraag: h.bijAanvraag });
      continue;
    }
    const { reden, latenWeten, andereZaak } = h.sluiting;
    const inPortaal = reden !== 'overleden' && (await opslag.heeftEindebericht(melding, 'zaak gesloten', h.op));
    verloop.push({
      handeling: 'gesloten',
      ...vast,
      reden,
      latenWeten,
      andereZaak,
      kanaal: reden === 'overleden' ? null : inPortaal ? 'portaal' : 'post',
      bijAanvraag: false,
    });
  }
  return verloop;
}

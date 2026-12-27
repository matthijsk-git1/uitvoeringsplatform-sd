import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  betaalkenmerk,
  type Betaalafhandeling,
  type Betaalopdracht,
  type Betaalrekening,
  type Betaalstand,
  betaalstandVan,
  betalenUiterlijk,
  isDringend,
  type Rekeningvervolg,
  rekeningVervolg,
  type Weigerreden,
} from '../domain/betaling.js';
import { leesRekeningnummer, type Rekeningnummer } from '../domain/rekeningnummer.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BETALING } from './bijstand-betalen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import {
  BEOORDELEN,
  eigenAanvraag,
  type EigenAanvraag,
  leesBijEigenAanvraag,
  werkOnderLock,
  type Werkuitkomst,
} from './eigen-aanvraag.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';
import { bijstandszaakkopVan, type MetBijstandszaakkop } from './zaakkop.js';

// R-069 Een ander rekeningnummer (docs/context/inkomen/regels.md; ADR-0049, aanvulling 2026-12-26; V-I23, V-I27). De consulent van de aanvraag legt vast wat de
// inwoner doorgaf. Is de opdracht nog niet aangeboden, dan vervalt een vrijgave. Kwam de betaling terug, of weigerde het financiële systeem het nummer, dan
// ontstaat één vervangende opdracht met een nieuw kenmerk. Wie dat deed, geeft haar niet vrij. De consulent ziet het nummer dat er staat niet (R-072), en de
// audit noemt het nooit.

export const REKENING = 'inkomensrekening';
const VASTLEGGEN = 'vastleggen';

/** Wat de consulent over het betalen ziet. Elk veld erbij is een beslissing over privacy; het bedrag staat al bij het besluit. */
export interface BetalingVoorDeConsulent extends MetBijstandszaakkop {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** Welk rekeningnummer er nu geldt, niet het nummer zelf; voor `gezien` bij het vastleggen. */
  readonly rekening: number;
  /** Null zolang er geen betaalopdracht is. */
  readonly stand: Betaalstand | null;
  /** Alleen bij `geweigerd`, en alleen als het financiële systeem een reden gaf. */
  readonly weigerreden: Weigerreden | null;
  /** Betaalde de gemeente buiten het systeem: wanneer, en hoe. Anders null. */
  readonly afhandeling: Pick<Betaalafhandeling, 'betaaldOp' | 'toelichting'> | null;
  /** De laatste dag om te betalen; null zonder opdracht, of als het besluit er na een herstel niet meer is. */
  readonly uiterlijk: Kalenderdatum | null;
  readonly dringend: boolean;
  /** Wat een ander rekeningnummer nu doet, of null als dat niet kan. */
  readonly mogelijk: Rekeningvervolg | null;
}

export const CONSULENTBETALING_VELDEN = [
  'zaakkop',
  'aanvraag',
  'zaaknummer',
  'rekening',
  'stand',
  'weigerreden',
  'afhandeling',
  'uiterlijk',
  'dringend',
  'mogelijk',
] as const satisfies readonly (keyof BetalingVoorDeConsulent)[];

export interface Rekeninginvoer {
  /** Het volgnummer van de rekening op het scherm. */
  readonly gezien: number;
  /** Zoals de consulent het intypt. */
  readonly rekeningnummer: string;
}

interface Rekeningzaak {
  readonly aanvraag: EigenAanvraag;
  readonly rekening: Betaalrekening;
  readonly opdracht: Betaalopdracht | undefined;
}

export class RekeningnummerWijzigen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurige UUID, voor het kenmerk van een vervangende opdracht. */
    private readonly nieuwId: () => string,
  ) {}

  inzien(consulent: Inkomensmedewerker, id: string): Promise<BetalingVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const gelezen = await this.#toon(opslag, consulent, aanvraag);
      await opslag.schrijfAudit(regel(consulent, 'raadplegen', `${id}/${gelezen.rekening}`));
      return gelezen;
    });
  }

  /** Zolang er nog niets is aangeboden. Een vrijgave voor het oude nummer vervalt. */
  wijzig(consulent: Inkomensmedewerker, id: string, invoer: Rekeninginvoer): Promise<BetalingVoorDeConsulent> {
    return this.#metNummer(consulent, id, invoer, 'wijzigen', async (opslag, zaak, nummer) => {
      const vastgelegd = { rekeningnummer: nummer, actor: consulent.id, tijdstip: this.nu() };
      await this.#legNummerVast(opslag, consulent, zaak, nummer);
      const { opdracht } = zaak;
      if (opdracht !== undefined) {
        const volgnummer = opdracht.rekening.volgnummer + 1;
        await opslag.voegBetaalrekeningToe({ kenmerk: opdracht.kenmerk, volgnummer, ...vastgelegd });
      }
    });
  }

  /**
   * Eén nieuwe opdracht voor een betaling die terugkwam of om het rekeningnummer is geweigerd: zelfde besluit en bedrag, ander kenmerk. Na een teruggave mag het
   * hetzelfde nummer zijn [P]: een geblokkeerde rekening (B-099) kan weer open zijn.
   */
  vervang(consulent: Inkomensmedewerker, id: string, invoer: Rekeninginvoer): Promise<BetalingVoorDeConsulent> {
    return this.#metNummer(consulent, id, invoer, 'vervangen', async (opslag, zaak, nummer) => {
      const { opdracht } = zaak;
      if (opdracht === undefined) throw new Error('Vervangen zonder opdracht');
      if (nummer !== zaak.rekening.rekeningnummer) await this.#legNummerVast(opslag, consulent, zaak, nummer);
      const kenmerk = betaalkenmerk(this.nieuwId());
      const { aanvraag, besluit, bedrag, naam } = opdracht;
      const vastgelegd = { rekeningnummer: nummer, actor: consulent.id, tijdstip: this.nu() };
      await opslag.voegBetaalopdrachtToe({
        kenmerk,
        aanvraag,
        besluit,
        bedrag,
        naam,
        vervangt: opdracht.kenmerk,
        ...vastgelegd,
      });
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'klaarzetten', kenmerk, BEOORDELEN, BETALING));
    });
  }

  /** Onder de lock van de aanvraag en van het betaalproces, met de toetsen die voor beide gelden. */
  #metNummer(
    consulent: Inkomensmedewerker,
    id: string,
    { gezien, rekeningnummer }: Rekeninginvoer,
    vervolg: Rekeningvervolg,
    werk: (opslag: Inkomenswerkopslag, zaak: Rekeningzaak, nummer: Rekeningnummer) => Promise<void>,
  ): Promise<BetalingVoorDeConsulent> {
    return werkOnderLock(
      this.transacties,
      consulent,
      (handeling) => regel(consulent, handeling, id),
      VASTLEGGEN,
      (opslag) => leesOnderLock(opslag, consulent, id),
      async (opslag, zaak): Promise<Werkuitkomst<BetalingVoorDeConsulent>> => {
        if (rekeningVervolg(zaak.opdracht) !== vervolg) {
          const reden = vervolg === 'wijzigen' ? 'betaling loopt al' : 'niets te vervangen';
          return { weigering: new InkomensstandPastNiet(reden) };
        }
        if (zaak.rekening.volgnummer !== gezien) {
          return { weigering: new InkomensstandPastNiet('rekeningnummer veranderd') };
        }
        const nummer = leesRekeningnummer(rekeningnummer);
        if (nummer === null) return { weigering: new InkomensinvoerGeweigerd('rekeningnummer klopt niet') };
        if ((await opslag.geweigerdeRekeningnummers(id)).includes(nummer)) {
          return { weigering: new InkomensinvoerGeweigerd('rekeningnummer al geweigerd') };
        }
        if (vervolg === 'wijzigen' && nummer === zaak.rekening.rekeningnummer) {
          return { weigering: new InkomensinvoerGeweigerd('rekeningnummer niet veranderd') };
        }
        await werk(opslag, zaak, nummer);
        return { klaar: await this.#toon(opslag, consulent, zaak.aanvraag) };
      },
    );
  }

  async #legNummerVast(
    opslag: Inkomenswerkopslag,
    consulent: Inkomensmedewerker,
    { aanvraag, rekening }: Rekeningzaak,
    rekeningnummer: Rekeningnummer,
  ): Promise<void> {
    const volgnummer = rekening.volgnummer + 1;
    await opslag.voegInkomensrekeningToe({
      aanvraag: aanvraag.id,
      volgnummer,
      rekeningnummer,
      actor: consulent.id,
      tijdstip: this.nu(),
    });
    await opslag.schrijfAudit(regel(consulent, VASTLEGGEN, `${aanvraag.id}/${volgnummer}`));
  }

  async #toon(
    opslag: Inkomenswerkopslag,
    { gemeente }: Inkomensmedewerker,
    aanvraag: EigenAanvraag,
  ): Promise<BetalingVoorDeConsulent> {
    const rekening = await geldende(opslag, aanvraag.id);
    const opdracht = await opslag.laatsteBetaalopdracht(aanvraag.id);
    const { betaaldOp, toelichting } = opdracht?.afhandeling ?? {};
    const vandaag = dagInNederland(this.nu());
    return {
      zaakkop: await bijstandszaakkopVan(opslag, gemeente, aanvraag, vandaag),
      aanvraag: aanvraag.id,
      zaaknummer: aanvraag.zaaknummer,
      rekening: rekening.volgnummer,
      stand: opdracht ? betaalstandVan(opdracht) : null,
      weigerreden: opdracht?.weigerreden ?? null,
      afhandeling: betaaldOp === undefined || toelichting === undefined ? null : { betaaldOp, toelichting },
      uiterlijk: opdracht ? betalenUiterlijk(opdracht) : null,
      dringend: opdracht !== undefined && isDringend(opdracht, vandaag),
      mogelijk: rekeningVervolg(opdracht),
    };
  }
}

async function geldende(opslag: Inkomenswerkopslag, aanvraag: string): Promise<Betaalrekening> {
  const rekening = await opslag.inkomensrekening(aanvraag);
  if (rekening === undefined) throw new Error('Een aanvraag zonder rekeningnummer');
  return rekening;
}

/** Eerst de aanvraag, dan de lock van het betaalproces, en pas dan lezen hoe het ervoor staat (LES-0015). */
async function leesOnderLock(
  opslag: Inkomenswerkopslag,
  consulent: Inkomensmedewerker,
  id: string,
): Promise<Werkuitkomst<Rekeningzaak>> {
  await opslag.vergrendelAanvraag(id);
  const aanvraag = await eigenAanvraag(opslag, consulent, id);
  if (aanvraag === undefined) return { weigering: new InkomensaanvraagNietGevonden() };
  if (!aanvraag.toewijzing.opgepakt) return { weigering: new InkomensstandPastNiet('nog niet opgepakt') };
  // Een nieuwe opdracht ontstaat alleen onder de lock van de aanvraag: dit blijft dus dezelfde.
  const gevonden = await opslag.laatsteBetaalopdracht(id);
  if (gevonden !== undefined) await opslag.vergrendelBetaling(gevonden.kenmerk);
  return {
    klaar: {
      aanvraag,
      rekening: await geldende(opslag, id),
      opdracht: gevonden && (await opslag.laatsteBetaalopdracht(id)),
    },
  };
}

const regel = (consulent: Inkomensmedewerker, handeling: string, object: string) =>
  auditregelVanMedewerker(consulent, handeling, object, BEOORDELEN, REKENING);

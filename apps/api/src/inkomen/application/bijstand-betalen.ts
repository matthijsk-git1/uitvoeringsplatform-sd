import type { Doel } from '../../autorisatie/domain/doel.js';
import type { VastgesteldBesluit } from '../domain/inkomensbesluit.js';
import {
  betaalkenmerk,
  type Betaalopdracht,
  type Betaalstand,
  betaalstandVan,
  redenNietVrijgeven,
} from '../domain/betaling.js';
import type { Centen } from '../domain/centen.js';
import type { Rekeningnummer } from '../domain/rekeningnummer.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { inwonerVan } from './bijstand-behandelen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './bijstand-beoordelen.js';
import { werkOnderLock } from './eigen-aanvraag.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { AanvraagMetToewijzing, Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-069 Een toekenning klaarzetten om te betalen, en de opdracht vrijgeven (docs/context/inkomen/regels.md; ADR-0049, ADR-0050). Klaarzetten hoort bij het
// bekendmaken, in dezelfde transactie. Vrijgeven doet de uitkeringsadministrateur, voor de hele gemeente. Hij ziet alleen wat een betaling nodig heeft, en
// niet waarvoor ze is (IN-I4 in docs/dreigingsmodel/inkomen.md). De audit noemt het kenmerk, nooit een bedrag of een rekeningnummer.

const DOEL: Doel = 'bijstand betalen';
const ROL = 'uitkeringsadministrateur';
export const BETALING = 'inkomensbetaling';

/** Wat de uitkeringsadministrateur ziet. Elk veld erbij is een beslissing over privacy. */
export interface BetalingInDeLijst {
  readonly kenmerk: string;
  readonly naam: string;
  readonly rekeningnummer: Rekeningnummer;
  readonly bedrag: Centen;
  /** Welk rekeningnummer dit is, voor het vrijgeven. */
  readonly rekening: number;
  readonly stand: Betaalstand;
  /** Waarom deze medewerker haar niet vrijgeeft, of null. */
  readonly houdtTegen: 'eigen zaak' | null;
}

export const BETALING_VELDEN = [
  'kenmerk',
  'naam',
  'rekeningnummer',
  'bedrag',
  'rekening',
  'stand',
  'houdtTegen',
] as const satisfies readonly (keyof BetalingInDeLijst)[];

/** Een toekenning die net is bekendgemaakt, in dezelfde transactie. Een afwijzing geeft geen opdracht. */
export async function zetBetalingKlaar(
  opslag: Inkomenswerkopslag,
  aanvraag: Pick<AanvraagMetToewijzing, 'id' | 'persoon' | 'datumVanOntvangst'>,
  { kern }: Pick<VastgesteldBesluit, 'kern'>,
  door: { readonly volgnummer: number; readonly actor: string; readonly tijdstip: string; readonly uuid: string },
): Promise<string | null> {
  if (kern.soort !== 'toekenning') return null;
  const rekeningnummer = await opslag.rekeningnummer(aanvraag.id);
  if (rekeningnummer === undefined) throw new Error('Een toekenning zonder rekeningnummer');
  const kenmerk = betaalkenmerk(door.uuid);
  await opslag.voegBetaalopdrachtToe({
    kenmerk,
    aanvraag: aanvraag.id,
    besluit: door.volgnummer,
    bedrag: kern.bedrag,
    naam: (await inwonerVan(opslag, aanvraag)).naam,
    rekeningnummer,
    actor: door.actor,
    tijdstip: door.tijdstip,
  });
  return kenmerk;
}

export class BijstandBetalen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Wat nog niet is betaald; een auditregel per opdracht. */
  async lijst(medewerker: Inkomensmedewerker): Promise<BetalingInDeLijst[]> {
    if (!heeftDoel(medewerker, ROL, DOEL)) throw new GeenInkomensrol();
    return this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      const opdrachten = await opslag.openBetaalopdrachten();
      for (const { kenmerk } of opdrachten) await opslag.schrijfAudit(regel(medewerker, 'raadplegen', kenmerk));
      return opdrachten.map((opdracht) => toon(medewerker, opdracht));
    });
  }

  /** `rekening` is het rekeningnummer dat hij zag; is er intussen een ander, dan geeft hij niets vrij. */
  async geefVrij(medewerker: Inkomensmedewerker, kenmerk: string, rekening: number): Promise<BetalingInDeLijst> {
    return werkOnderLock(
      this.transacties,
      medewerker,
      (handeling) => regel(medewerker, handeling, kenmerk),
      'vrijgeven',
      async (opslag) => {
        // De aanvraag van een opdracht verandert nooit. Eerst haar lock, dan lezen wat er nu geldt (LES-0015).
        const gevonden = heeftDoel(medewerker, ROL, DOEL) ? await opslag.betaalopdracht(kenmerk) : undefined;
        if (gevonden === undefined) return { weigering: new InkomensaanvraagNietGevonden() };
        await opslag.vergrendelAanvraag(gevonden.aanvraag);
        const nu = await opslag.betaalopdracht(kenmerk);
        return nu === undefined ? { weigering: new InkomensaanvraagNietGevonden() } : { klaar: nu };
      },
      async (opslag, opdracht) => {
        const reden = redenNietVrijgeven(medewerker.id, opdracht);
        if (reden !== null) return { weigering: new InkomensinvoerGeweigerd(reden) };
        // Na een herstel kan het besluit weg zijn; dan is er niets om op te betalen (ADR-0049).
        if (opdracht.bekendgemaaktOp === null) return { weigering: new InkomensstandPastNiet('besluit ontbreekt') };
        if (opdracht.rekening.volgnummer !== rekening) {
          return { weigering: new InkomensstandPastNiet('rekeningnummer veranderd') };
        }
        if (opdracht.vrijgegeven) return { weigering: new InkomensstandPastNiet('al vrijgegeven') };
        await opslag.voegBetaalvrijgaveToe({ kenmerk, rekening, actor: medewerker.id, tijdstip: this.nu() });
        await opslag.schrijfAudit(regel(medewerker, 'vrijgeven', kenmerk));
        return { klaar: toon(medewerker, { ...opdracht, vrijgegeven: true }) };
      },
    );
  }
}

const regel = (medewerker: Inkomensmedewerker, handeling: string, kenmerk: string) =>
  auditregelVanMedewerker(medewerker, handeling, kenmerk, DOEL, BETALING);

const toon = (medewerker: Inkomensmedewerker, opdracht: Betaalopdracht): BetalingInDeLijst => ({
  kenmerk: opdracht.kenmerk,
  naam: opdracht.naam,
  rekeningnummer: opdracht.rekening.rekeningnummer,
  bedrag: opdracht.bedrag,
  rekening: opdracht.rekening.volgnummer,
  stand: betaalstandVan(opdracht),
  houdtTegen: redenNietVrijgeven(medewerker.id, opdracht),
});

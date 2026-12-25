import {
  type Beoordeling,
  LEGE_BEOORDELING,
  type NaamVanDeel,
  ontbreektInBeoordeling,
  toetsBeoordeling,
} from '../domain/beoordeling.js';
import {
  BEOORDELEN,
  eigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  werkAanEigenAanvraag,
} from './eigen-aanvraag.js';
import { leesBesluit, redenNietMeerTeWijzigen } from './besluitstukken.js';
import { auditregelVanMedewerker, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Beoordelingsrij, Jeugdwerktransacties } from './jeugdwerkopslag.js';

// R-042 De beoordeling door de jeugdconsulent (docs/context/jeugd/regels.md). Elke keer opslaan is een nieuwe versie, en een
// eerdere verdwijnt niet. Het verzoek noemt de versie die de consulent zag: heeft een ander scherm intussen opgeslagen, dan
// 409 en gaat er niets verloren. De inhoud staat nooit in de audit, en nooit in het portaal.

export const BEOORDELING = 'jeugdbeoordeling';

/** De laatste versie; versie 0 en lege delen als er nog niets is opgeslagen. */
export interface BeoordelingVoorDeConsulent extends Beoordeling {
  readonly aanvraag: string;
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  readonly ontbreekt: readonly NaamVanDeel[];
}

export const BEOORDELING_VELDEN = [
  'aanvraag',
  'versie',
  'opgeslagenOp',
  'hulpvraag',
  'problemen',
  'nodigeHulp',
  'eigenMogelijkheden',
  'andereWet',
  'betrokkenheidKind',
  'verantwoordelijke',
  'ontbreekt',
] as const satisfies readonly (keyof BeoordelingVoorDeConsulent)[];

const voorDeConsulent = (aanvraag: string, rij: Beoordelingsrij | undefined): BeoordelingVoorDeConsulent => ({
  aanvraag,
  versie: rij?.versie ?? 0,
  opgeslagenOp: rij?.tijdstip ?? null,
  ...(rij?.beoordeling ?? LEGE_BEOORDELING),
  ontbreekt: ontbreektInBeoordeling(rij?.beoordeling ?? LEGE_BEOORDELING),
});

export class Beoordelen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async inzien(consulent: Jeugdmedewerker, id: string): Promise<BeoordelingVoorDeConsulent> {
    const gevonden = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const mag = (await eigenAanvraag(opslag, consulent, id)) !== undefined;
      const handeling = mag ? 'raadplegen' : 'raadplegen geweigerd';
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN, BEOORDELING));
      return mag ? voorDeConsulent(id, await opslag.laatsteBeoordeling(id)) : undefined;
    });
    if (gevonden === undefined) throw new JeugdaanvraagNietGevonden();
    return gevonden;
  }

  /** Een nieuwe versie; onvolledig mag. */
  slaOp(
    consulent: Jeugdmedewerker,
    id: string,
    /** De versie die de consulent zag; 0 als er nog geen was. */
    gezien: number,
    invoer: Beoordeling,
  ): Promise<BeoordelingVoorDeConsulent> {
    return werkAanEigenAanvraag(
      this.transacties,
      consulent,
      id,
      'opslaan',
      async (opslag) => {
        // Wat aan het besluit ten grondslag lag, blijft zoals het was (R-043).
        const vast = redenNietMeerTeWijzigen((await leesBesluit(opslag, id)).stand);
        if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
        const toets = toetsBeoordeling(invoer);
        if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
        const laatste = (await opslag.laatsteBeoordeling(id))?.versie ?? 0;
        if (laatste !== gezien) return { weigering: new JeugdstandPastNiet('beoordeling veranderd') };
        const rij = { versie: laatste + 1, beoordeling: toets.beoordeling, tijdstip: this.nu() };
        await opslag.voegBeoordelingToe({ aanvraag: id, ...rij, actor: consulent.id });
        return { klaar: voorDeConsulent(id, rij) };
      },
      BEOORDELING,
    );
  }
}

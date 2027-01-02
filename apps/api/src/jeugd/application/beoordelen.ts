import {
  type Beoordeling,
  LEGE_BEOORDELING,
  type NaamVanDeel,
  ontbreektInBeoordeling,
  toetsBeoordeling,
} from '../domain/beoordeling.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  werkAanAanvraagVanOuder,
} from './eigen-aanvraag.js';
import { waaromVast } from './besluitstukken.js';
import { auditregelVanMedewerker, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { type Beoordelingsrij, isVanEenOuder, type Jeugdwerktransacties } from './jeugdwerkopslag.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { jeugdzaakkopVan, type MetJeugdzaakkop } from './zaakkop.js';

// R-042 De beoordeling door de jeugdconsulent (docs/context/jeugd/regels.md). Elke keer opslaan is een nieuwe versie, en een
// eerdere verdwijnt niet. Het verzoek noemt de versie die de consulent zag: heeft een ander scherm intussen opgeslagen, dan
// 409 en gaat er niets verloren. De inhoud staat nooit in de audit, en nooit in het portaal.

export const BEOORDELING = 'jeugdbeoordeling';

/** De laatste versie; versie 0 en lege delen als er nog niets is opgeslagen. */
export interface BeoordelingVoorDeConsulent extends Beoordeling {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  readonly ontbreekt: readonly NaamVanDeel[];
}

export const BEOORDELING_VELDEN = [
  'aanvraag',
  'zaaknummer',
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

const voorDeConsulent = (
  aanvraag: Pick<EigenAanvraag, 'id' | 'zaaknummer'>,
  rij: Beoordelingsrij | undefined,
): BeoordelingVoorDeConsulent => ({
  aanvraag: aanvraag.id,
  zaaknummer: aanvraag.zaaknummer,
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

  /** Met de kop van de zaak; opslaan geeft die niet. */
  async inzien(consulent: Jeugdmedewerker, id: string): Promise<BeoordelingVoorDeConsulent & MetJeugdzaakkop> {
    const gevonden = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const eigen = await eigenAanvraag(opslag, consulent, id);
      // Na een verwijzing is er geen beoordeling, maar de toets van R-113.
      const aanvraag = eigen && isVanEenOuder(eigen) ? eigen : undefined;
      const handeling = aanvraag ? 'raadplegen' : 'raadplegen geweigerd';
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN, BEOORDELING));
      return (
        aanvraag && {
          ...voorDeConsulent(aanvraag, await opslag.laatsteBeoordeling(id)),
          zaakkop: await jeugdzaakkopVan(opslag, aanvraag, kalenderdatum(dagInNederland(this.nu()))),
        }
      );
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
    return werkAanAanvraagVanOuder(
      this.transacties,
      consulent,
      id,
      'opslaan',
      async (opslag, aanvraag) => {
        // Wat aan het besluit ten grondslag lag, blijft zoals het was (R-043).
        const vast = await waaromVast(opslag, id);
        if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
        const toets = toetsBeoordeling(invoer);
        if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
        const laatste = (await opslag.laatsteBeoordeling(id))?.versie ?? 0;
        if (laatste !== gezien) return { weigering: new JeugdstandPastNiet('beoordeling veranderd') };
        const rij = { versie: laatste + 1, beoordeling: toets.beoordeling, tijdstip: this.nu() };
        await opslag.voegBeoordelingToe({ aanvraag: id, ...rij, actor: consulent.id });
        return { klaar: voorDeConsulent(aanvraag, rij) };
      },
      BEOORDELING,
    );
  }
}

import { type Intrekking, type Intrekweg, toetsIntrekking } from '../../intrekking/domain/intrekking.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { naamVan } from '../../personen/domain/naam.js';
import { type Bekendmakingskanaal, kanaalVoor, redenVoorBevoegdheid } from '../domain/besluit.js';
import {
  bevestigJeugdintrekking,
  JEUGDINTREKKINGSBEVESTIGING_VELDEN,
  type Jeugdintrekkingsbevestiging,
  redenNietIntrekken,
} from '../domain/intrekking.js';
import { leesBesluit, redenNietMeerTeWijzigen } from './besluitstukken.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet, werkAanEigenAanvraag } from './eigen-aanvraag.js';
import { gezagOnderSlot, type Toets, vraagGezag } from './gezag-vragen.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties, VastgelegdeIntrekking } from './jeugdwerkopslag.js';
import { zaakdeelVan } from './jeugdzaken-behandelen.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';

// R-049 Een aanvraag jeugdhulp intrekken (docs/context/jeugd/regels.md; ADR-0045, aanvulling Jeugd). De ouder die aanvroeg, laat weten
// dat hij niet verder wil; de jeugdconsulent met de zaak legt de dag en de manier vast, tot het besluit is vastgesteld [P]. Alleen als
// die ouder nu als enige het gezag heeft (R-039): de bron wordt opnieuw gevraagd, buiten een transactie en pas als al het andere klopt.
// Daarna in één transactie, onder de lock die het vaststellen ook neemt: nog een keer alles toetsen, de intrekking, de bevestiging en
// het sluiten van het dossier (R-046). Er komt geen besluit, dus geen toewijzing voor de aanbieder en geen bezwaar.
// De bevestiging is een bericht in het portaal voor wie daarmee instemde en het daar kan openen (B-007 art. 2:8), en anders een brief die
// de consulent afdrukt. Ook daarvoor telt het gezag van dat moment.

const INTREKKEN = 'intrekken';
const INTREKKEN_IN_DE_AUDIT = 'aanvraag intrekken';
const OPENEN = 'intrekkingsbrief openen';

export interface JeugdaanvraagIngetrokken {
  readonly id: string;
  readonly ingetrokkenOp: string;
  readonly weg: Intrekweg;
  readonly kanaal: Bekendmakingskanaal;
}

export const JEUGDAANVRAAG_INGETROKKEN_VELDEN = [
  'id',
  'ingetrokkenOp',
  'weg',
  'kanaal',
] as const satisfies readonly (keyof JeugdaanvraagIngetrokken)[];

/** De bevestiging om af te drukken. Zonder adres, zoals de brief met een besluit (JG-I5). */
export interface Jeugdintrekkingsbrief extends Jeugdintrekkingsbevestiging {
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** De naam van de ouder die aanvroeg. */
  readonly aan: string;
}

export const JEUGDINTREKKINGSBRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  ...JEUGDINTREKKINGSBEVESTIGING_VELDEN,
] as const satisfies readonly (keyof Jeugdintrekkingsbrief)[];

export class JeugdaanvraagIntrekken {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly toets: Pick<KinderenToetsen, 'vanDeAanvrager'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurig ID voor het bericht. */
    private readonly nieuwId: () => string,
  ) {}

  /** Eén keer, en niet terug te draaien. 409 na het vaststellen of het sluiten; 422 op de invoer en op het gezag. */
  async trekIn(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: { readonly dag: string; readonly weg: string },
  ): Promise<JeugdaanvraagIngetrokken> {
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));

    const kan: Toets<Intrekking> = async (opslag, aanvraag) => {
      const reden = redenNietMeerTeWijzigen((await leesBesluit(opslag, id)).stand);
      if (reden !== null) return { weigering: new JeugdstandPastNiet(reden) };
      const toets = toetsIntrekking(invoer, { aanvraagdatum: aanvraag.datumVanOntvangst, vandaag });
      return toets.geldig ? { klaar: toets.intrekking } : { weigering: new JeugdinvoerGeweigerd(toets.fout) };
    };
    const aanvrager = await vraagGezag(
      this.transacties,
      this.toets,
      consulent,
      id,
      { handeling: INTREKKEN, inDeAudit: INTREKKEN_IN_DE_AUDIT, tijdstip },
      kan,
    );

    return werkAanEigenAanvraag(this.transacties, consulent, id, INTREKKEN_IN_DE_AUDIT, async (opslag, aanvraag) => {
      const mag = await kan(opslag, aanvraag);
      if ('weigering' in mag) return mag;
      const uitkomst = await gezagOnderSlot(opslag, aanvraag, aanvrager);
      const { andereOuderNodig } = aanvrager.bevoegdheid;
      const reden = redenNietIntrekken({ uitkomst, andereOuderNodig });
      if (reden !== null) return { weigering: new JeugdinvoerGeweigerd(reden) };

      const intrekking = mag.klaar;
      const zaak = await zaakdeelVan(opslag, aanvraag, vandaag);
      await opslag.voegIntrekkingToe({ aanvraag: id, ...intrekking, actor: consulent.id, tijdstip });
      const kanaal = kanaalVoor({ instemming: zaak.instemmingPortaal, leeftijd: zaak.kind.leeftijd });
      if (kanaal === 'portaal') {
        await opslag.voegBerichtToe({
          id: this.nieuwId(),
          aanvraag: id,
          persoon: aanvraag.aanvrager,
          soort: 'aanvraag ingetrokken',
          inhoud: bevestigJeugdintrekking(intrekking, overAanvraag(zaak), vandaag),
          toegankelijkOp: tijdstip,
        });
      }
      // Zonder besluit is er geen toewijzing, en dus ook geen antwoord van een aanbieder.
      await opslag.voegSluitingToe({ aanvraag: id, actor: consulent.id, tijdstip, retourenGezien: 0 });
      return { klaar: { id, ...intrekking, kanaal } };
    });
  }

  /** De brief voor wie geen bericht in het portaal kreeg; zo vaak als nodig, zolang de ouder het gezag heeft. */
  async openBrief(consulent: Jeugdmedewerker, id: string): Promise<Jeugdintrekkingsbrief> {
    const kan: Toets<VastgelegdeIntrekking> = async (opslag) => {
      const { intrekking } = await opslag.besluitstukken(id);
      if (intrekking === undefined) return { weigering: new JeugdstandPastNiet('niet ingetrokken') };
      if (intrekking.kanaal === 'portaal') return { weigering: new JeugdstandPastNiet('staat in het portaal') };
      return { klaar: intrekking };
    };
    const aanvrager = await vraagGezag(
      this.transacties,
      this.toets,
      consulent,
      id,
      { handeling: OPENEN, tijdstip: this.nu() },
      kan,
    );

    return werkAanEigenAanvraag(this.transacties, consulent, id, OPENEN, async (opslag, aanvraag) => {
      const mag = await kan(opslag, aanvraag);
      if ('weigering' in mag) return mag;
      const reden = redenVoorBevoegdheid(await gezagOnderSlot(opslag, aanvraag, aanvrager));
      if (reden !== null) return { weigering: new JeugdinvoerGeweigerd(reden) };
      const dagtekening = kalenderdatum(dagInNederland(mag.klaar.vastgelegdOp));
      const zaak = await zaakdeelVan(opslag, aanvraag, dagtekening);
      return {
        klaar: {
          zaaknummer: aanvraag.zaaknummer,
          aan: naamVan(await opslag.wieIs(aanvraag.aanvrager)),
          ...bevestigJeugdintrekking(mag.klaar, overAanvraag(zaak), dagtekening),
        },
      };
    });
  }
}

const overAanvraag = (zaak: Awaited<ReturnType<typeof zaakdeelVan>>) => ({
  aanvraagdatum: zaak.datumVanOntvangst,
  voorziening: zaak.voorziening,
  kind: zaak.kind.naam,
});

import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import { type Doorstuurinvoer, toetsDoorsturing } from '../../zaakeinde/domain/doorsturen.js';
import type { Bekendmakingskanaal } from '../domain/beschikking.js';
import { bevestigDoorsturing } from '../domain/zaakeinde.js';
import { AanvraagGeweigerd } from './aanvraag-vastleggen.js';
import type { Beschikkingtransacties } from './beschikkingopslag.js';
import { StandVeranderd } from './dossier.js';
import { nietMeerTeBeëindigen, werkAanZaakeinde } from './werk-aan-zaakeinde.js';

// R-091 Een melding of aanvraag doorsturen (docs/context/wmo-aanvraag/regels.md; ADR-0055). De consulent legt vast dat hij haar doorstuurde naar een
// andere gemeente of instantie (B-007 art. 2:3 lid 1); het sturen zelf gebeurt buiten het systeem. In dezelfde transactie gaat de melding naar
// `afgerond`, zonder besluit, toewijzing of bezwaartermijn. Niet terug te draaien. De auditregel noemt de ontvanger niet.

const HANDELING = 'doorsturen';

export interface Doorgestuurd {
  readonly melding: string;
  readonly doorgestuurdOp: string;
  /** Hoe de cliënt het hoort: `portaal` is een bericht, `post` een brief die de consulent afdrukt. */
  readonly kanaal: Bekendmakingskanaal;
}

/** Vaste velden van het antwoord; een test bewaakt ze. */
export const DOORGESTUURD_VELDEN = [
  'melding',
  'doorgestuurdOp',
  'kanaal',
] as const satisfies readonly (keyof Doorgestuurd)[];

export class ZaakDoorsturen {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een nieuw ID voor het bericht aan de cliënt. */
    private readonly nieuwId: () => string,
  ) {}

  /** Eén keer. 409 met de reden als er een besluit is aangeboden of de zaak al eindigde; 422 op de invoer. */
  stuurDoor(medewerker: Medewerker, melding: string, invoer: Doorstuurinvoer): Promise<Doorgestuurd> {
    const tijdstip = this.nu();
    const vandaag = dagInNederland(tijdstip);
    return werkAanZaakeinde(this.transacties, medewerker, melding, HANDELING, vandaag, async (opslag, stand) => {
      const vast = nietMeerTeBeëindigen(stand);
      if (vast !== undefined) return { weigering: vast };
      if (stand.besluitAangeboden) return { weigering: new StandVeranderd('besluit aangeboden') };
      const meldingsdatum = kalenderdatum(stand.melding.meldingsdatum);
      const toets = toetsDoorsturing(invoer, { ontvangenOp: meldingsdatum, vandaag });
      if (!toets.geldig) return { weigering: new AanvraagGeweigerd(toets.fout) };
      const { doorsturing } = toets;

      await opslag.voegDoorsturingToe(melding, { ...doorsturing, door: medewerker.id, op: tijdstip });
      const kanaal = (await opslag.heeftInstemming(stand.cliënt)) ? 'portaal' : 'post';
      if (kanaal === 'portaal') {
        await opslag.voegAanvraagberichtToe({
          id: this.nieuwId(),
          persoon: stand.cliënt,
          melding,
          soort: 'doorgestuurd',
          inhoud: bevestigDoorsturing(doorsturing, {
            dagtekening: vandaag,
            meldingsdatum,
            aanvraagdatum: stand.aanvraag?.aanvraagdatum ?? null,
          }),
          toegankelijkOp: tijdstip,
        });
      }
      await opslag.rondAf(melding);
      return { klaar: { melding, doorgestuurdOp: doorsturing.doorgestuurdOp, kanaal } };
    });
  }
}

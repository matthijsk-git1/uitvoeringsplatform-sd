import { KETENVERZENDER } from '../../berichtenverkeer/application/verzendproces.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Brp } from '../../personen/application/brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import {
  type CliëntVoorBericht,
  maakToewijzing,
  type ProductVanGemeente,
  stelToewijzingsberichtOp,
  type Toewijzing,
} from '../domain/toewijzing.js';
import { type Berichtenformaat, geldigeXml } from './berichtenformaat.js';
import type { Beschikkingopslag } from './beschikkingopslag.js';
import { BeschikkingGeweigerd, type Dossier, inhoudVan } from './dossier.js';

// R-031 De toewijzing naar de aanbieder (docs/context/wmo-aanvraag/regels.md; ADR-0038, optie 1A, 2A en 3A): in de transactie
// van het bekendmaken maakt de systeemactor `ketenverzender` één toewijzing met één toewijzingsnummer en, tenzij de
// consulent "niet via het berichtenverkeer" zette (B-002 OP003), één toewijzingsbericht in de uitgaande wachtrij: de
// XML, getoetst tegen de XSD, als momentopname. Daarvoor één auditregel `toewijzen` met het doel `levering door
// aanbieder`. De naam, het geslacht en het adres van de cliënt komen op dat moment uit de BRP (K6).
// Bij een afwijzing (R-088) en bij niet behandelen (R-090) gebeurt er niets van dit alles: er is geen toewijzing, en dus ook geen proef van het bericht.
// Vooraf de toets of dat kan:
//   - de gemeente heeft een gemeentecode en een product met een aanbieder bij de voorziening (422 `gemeente niet
//     ingesteld`);
//   - gaat de toewijzing met een bericht: de cliënt heeft een BSN en de BRP kent hem (422 `cliënt zonder BSN` of
//     `cliënt niet in de BRP`) [P]: zonder die gegevens is er geen geldig bericht, en vóór bekendmaking gaat er niets
//     uit; [Q] in R-031;
//   - een proef van het bericht past in het formaat (422 `bericht niet geldig`): een straatnaam in de BRP kan langer zijn dan
//     de standaard toelaat.
// Die toets loopt bij het aanbieden (R-028), zodat de consulent het ziet en niet pas de besluitvormer, en nog eens bij het
// vaststellen en het bekendmaken: de BRP kan intussen veranderd zijn (AUD-024; ADR-0038, aanvulling 2026-12-24).

const DOEL_TOEWIJZEN: Doel = 'levering door aanbieder';

/** Wat er nodig is om toe te wijzen, getoetst. */
export interface TeToewijzen {
  readonly product: ProductVanGemeente;
  readonly gemeentecode: string;
  /** Undefined als de toewijzing niet via het berichtenverkeer gaat; de BRP wordt dan niet bevraagd. */
  readonly cliënt: CliëntVoorBericht | undefined;
}

export class ToewijzingBijBekendmaken {
  constructor(
    /** Een nieuw ID: voor de toewijzing en het bericht in de wachtrij. */
    private readonly nieuwId: () => string,
    private readonly brp: Brp,
    private readonly formaat: Berichtenformaat,
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    eis(KETENVERZENDER, DOEL_TOEWIJZEN);
  }

  /** Slaat niets op. `kan` is null als er niets toe te wijzen is. De auditregel van de handeling, ook een geweigerde, dekt de bevraging van de BRP. */
  async toets(
    opslag: Beschikkingopslag,
    gemeente: GemeenteId,
    dossier: Dossier,
    cliënt: string,
    tijdstip: string,
  ): Promise<{ readonly kan: TeToewijzen | null } | { readonly weigering: BeschikkingGeweigerd }> {
    if (laatsteInhoud(dossier).uitkomst !== 'toekenning') return { kan: null };
    // Na het vaststellen dat van de aanbieding: een wijziging van daarna raakt het besluit niet meer (GC-261).
    const product = dossier.aanbod;
    const { gemeentecode } = dossier.instelling;
    if (product === undefined || gemeentecode === null) {
      return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld') };
    }
    if (laatsteInhoud(dossier).redenNietViaBerichtenverkeer !== null) {
      return { kan: { product, gemeentecode, cliënt: undefined } };
    }
    const nummer = await opslag.bsnVan(cliënt);
    if (nummer === undefined) return { weigering: new BeschikkingGeweigerd('cliënt zonder BSN') };
    const bsn = parseBsn(nummer);
    const persoon = await this.brp.bevraag(gemeente, bsn);
    if (persoon === undefined) return { weigering: new BeschikkingGeweigerd('cliënt niet in de BRP') };
    const voorBericht: CliëntVoorBericht = {
      bsn,
      geboortedatum: persoon.geboortedatum,
      geslacht: persoon.geslacht,
      voornamen: persoon.voornamen,
      voorvoegsel: persoon.voorvoegsel,
      geslachtsnaam: persoon.geslachtsnaam,
      straat: persoon.straat,
      huisnummer: persoon.huisnummerGetal,
      huisletter: persoon.huisletter,
      postcode: persoon.postcode,
      plaats: persoon.woonplaats,
    };
    const kan = { product, gemeentecode, cliënt: voorBericht };
    // Een proef met een vast nummer: geen toewijzingsnummer en geen berichtidentificatie uit de reeks.
    const proef = this.#toewijzing(dossier, kan, tijdstip, 'proef', 1);
    if (this.#xml(proef, kan, voorBericht, '1') === undefined) {
      return { weigering: new BeschikkingGeweigerd('bericht niet geldig') };
    }
    return { kan };
  }

  /** `tijdstip` is nu; per post kan de dag van bekendmaken eerder liggen, en dan was de aanbieder nog niet aan zet. */
  async wijsToe(opslag: Beschikkingopslag, dossier: Dossier, kan: TeToewijzen | null, tijdstip: string): Promise<void> {
    if (kan === null) return;
    const { cliënt } = kan;
    const nummer = await opslag.volgendToewijzingsnummer();
    const toewijzing = this.#toewijzing(dossier, kan, tijdstip, this.nieuwId(), nummer);
    await opslag.voegToewijzingToe(toewijzing);
    if (cliënt !== undefined) {
      const identificatie = await opslag.volgendeBerichtidentificatie();
      const inhoud = this.#xml(toewijzing, kan, cliënt, identificatie);
      // De proef in `toets`, in dezelfde transactie en met dezelfde gegevens, paste wel.
      if (inhoud === undefined) throw new Error('Het toewijzingsbericht past niet, en de proef wel');
      await opslag.voegUitgaandBerichtToe(dossier.aanvraag.melding, {
        id: this.nieuwId(),
        toewijzing: toewijzing.id,
        soort: 'WMO301',
        identificatie,
        dagtekening: dagInNederland(tijdstip),
        aanleiding: 'bekendmaking',
        inhoud,
        gemaaktOp: tijdstip,
      });
    }
    await opslag.schrijfAudit({
      actor: KETENVERZENDER.id,
      actortype: 'systeem',
      handeling: 'toewijzen',
      objecttype: 'toewijzing',
      objectId: toewijzing.id,
      doel: DOEL_TOEWIJZEN,
    });
  }

  #toewijzing(dossier: Dossier, kan: TeToewijzen, tijdstip: string, id: string, toewijzingsnummer: number): Toewijzing {
    const { id: aanvraag, melding } = dossier.aanvraag;
    const inhoud = laatsteInhoud(dossier);
    const { product } = kan;
    const toewijzing = maakToewijzing({
      id,
      aanvraag,
      melding,
      toewijzingsnummer,
      product,
      bekendgemaaktOp: tijdstip,
      inhoud,
    });
    if (toewijzing === undefined) throw new Error('Een volledige conceptbeschikking gaf geen toewijzing');
    return toewijzing;
  }

  /** De XML van het eerste bericht, of undefined als het niet in het formaat past. */
  #xml(toewijzing: Toewijzing, kan: TeToewijzen, cliënt: CliëntVoorBericht, identificatie: string): string | undefined {
    const { gemeentecode, product } = kan;
    const bericht = stelToewijzingsberichtOp({
      toewijzing,
      gemeentecode,
      agbCode: product.agbCode,
      identificatie,
      cliënt,
    });
    if (bericht === undefined) throw new Error('Een toewijzing via het berichtenverkeer gaf geen bericht');
    return geldigeXml(this.formaat, bericht);
  }
}

/** Wat vaststaat, is de laatste versie van het concept: na het vaststellen komt er geen bij. */
function laatsteInhoud(dossier: Dossier) {
  if (dossier.laatste === undefined) throw new Error('Een beschikking zonder concept');
  return inhoudVan(dossier.laatste);
}

import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Aanbod } from '../../berichtenverkeer/domain/aanbod.js';
import { OngeldigBericht } from '../../berichtenverkeer/application/berichtenformaat.js';
import { KETENVERZENDER } from '../../berichtenverkeer/application/verzendproces.js';
import type { Toewijzingsbericht } from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Brp, BrpPersoon } from '../../personen/application/brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import {
  type Aanbiedertoewijzing,
  type Berichtgebrek,
  maakAanbiedertoewijzing,
  type PersoonVoorBericht,
  redenZonderBericht,
  stelToewijzingsberichtOp,
} from '../domain/aanbiedertoewijzing.js';
import type { Besluitinhoud } from '../domain/besluit.js';
import type { Berichtaanleiding } from './aanbiedertoewijzingsopslag.js';
import type { Jeugdaanvraag } from './jeugdopslag.js';
import type { Jeugdwerkopslag } from './jeugdwerkopslag.js';

// R-044 De toewijzing en het JW301 (docs/context/jeugd/regels.md; ADR-0044): op drie momenten, met dezelfde code. Bij het aanbieden
// een proef, zodat de consulent al vóór het besluit ziet wat er mist; bij het bekendmaken in dezelfde transactie als het
// besluit; en bij het opnieuw versturen. Het kind en de ouder komen elke keer vers uit de BRP. Kan er bij het bekendmaken geen bericht
// komen, dan is het besluit er wel, en de toewijzing met een taak die zegt waarom.

export const JEUGDTOEWIJZING = 'jeugdtoewijzing';
/** Het doel van de systeemactor bij alles wat naar de aanbieder gaat. */
export const LEVEREN: Doel = 'jeugdhulp laten leveren';

/** Maakt van een bericht de XML, en faalt met `OngeldigBericht` als die niet geldig is. */
export interface Toewijzingsformaat {
  maakToewijzingsbericht(bericht: Toewijzingsbericht): string;
}

type Aanvraagdeel = Pick<Jeugdaanvraag, 'id' | 'voorziening' | 'aanvrager' | 'jeugdige'>;

const voorBericht = (p: BrpPersoon | undefined): PersoonVoorBericht | undefined =>
  p && {
    geboortedatum: p.geboortedatum,
    geslacht: p.geslacht,
    voornamen: p.voornamen,
    voorvoegsel: p.voorvoegsel,
    geslachtsnaam: p.geslachtsnaam,
    straat: p.straat,
    huisnummer: p.huisnummerGetal,
    huisletter: p.huisletter,
    postcode: p.postcode,
    plaats: p.woonplaats,
  };

export class Toewijzingsberichten {
  constructor(
    private readonly brp: Brp,
    private readonly formaat: Toewijzingsformaat,
    private readonly nieuwId: () => string,
  ) {}

  /** Wat een geldig bericht nu in de weg staat; leeg als er geen bericht hoeft te komen. Slaat niets op. */
  async proef(
    opslag: Jeugdwerkopslag,
    gemeente: GemeenteId,
    aanvraag: Aanvraagdeel,
    inhoud: Besluitinhoud,
    tijdstip: string,
  ): Promise<readonly Berichtgebrek[]> {
    const toewijzing = await this.#toewijzing(opslag, aanvraag, inhoud, null, tijdstip, 1);
    if (toewijzing === undefined) return ['gemeente niet ingesteld'];
    if (toewijzing.redenNietViaBerichtenverkeer !== null) return [];
    const uitkomst = await this.#xml(opslag, gemeente, aanvraag, toewijzing, inhoud.telefoonOuder, tijdstip, '1');
    return 'ontbreekt' in uitkomst ? uitkomst.ontbreekt : [];
  }

  /** Eén toewijzing, met haar bericht of met een taak (V-J14, V-J16). In de transactie van het bekendmaken. */
  async wijsToe(
    opslag: Jeugdwerkopslag,
    gemeente: GemeenteId,
    aanvraag: Aanvraagdeel,
    inhoud: Besluitinhoud,
    /** Het product waarmee is vastgesteld (R-043); null als dat niet vastligt, en dan telt dat van nu. */
    vastgelegd: Aanbod | null,
    tijdstip: string,
  ): Promise<void> {
    const toewijzing = await this.#toewijzing(
      opslag,
      aanvraag,
      inhoud,
      vastgelegd,
      tijdstip,
      await opslag.volgendToewijzingsnummer(),
    );
    if (toewijzing === undefined) throw new Error('Een volledig besluit gaf geen toewijzing');
    await opslag.voegAanbiedertoewijzingToe(toewijzing);
    const regel: AuditRegel = {
      actor: KETENVERZENDER.id,
      actortype: 'systeem',
      handeling: 'toewijzen',
      objecttype: JEUGDTOEWIJZING,
      objectId: toewijzing.id,
      doel: LEVEREN,
    };
    await opslag.schrijfAudit(regel);
    const meldTaak = (reden: Parameters<Jeugdwerkopslag['voegToewijzingstaakToe']>[0]['reden']) =>
      opslag.voegToewijzingstaakToe({ toewijzing: toewijzing.id, bericht: null, reden, tijdstip });
    if (toewijzing.redenNietViaBerichtenverkeer !== null) return meldTaak('niet via het berichtenverkeer');
    const ontbreekt = await this.zetKlaar(
      opslag,
      gemeente,
      aanvraag,
      toewijzing,
      inhoud.telefoonOuder,
      tijdstip,
      'bekendmaking',
    );
    if (ontbreekt.length > 0) await meldTaak(redenZonderBericht(ontbreekt));
  }

  /** Zet een nieuw bericht in de wachtrij, of zegt wat er ontbreekt; dan is er niets veranderd. */
  async zetKlaar(
    opslag: Jeugdwerkopslag,
    gemeente: GemeenteId,
    aanvraag: Aanvraagdeel,
    toewijzing: Aanbiedertoewijzing,
    telefoonOuder: string | null,
    tijdstip: string,
    aanleiding: Berichtaanleiding,
  ): Promise<readonly Berichtgebrek[]> {
    const identificatie = await opslag.volgendeBerichtidentificatie();
    const uitkomst = await this.#xml(opslag, gemeente, aanvraag, toewijzing, telefoonOuder, tijdstip, identificatie);
    if ('ontbreekt' in uitkomst) return uitkomst.ontbreekt;
    await opslag.voegUitgaandBerichtToe({
      id: this.nieuwId(),
      toewijzing: toewijzing.id,
      identificatie,
      dagtekening: dagInNederland(tijdstip),
      aanleiding,
      inhoud: uitkomst.xml,
      gemaaktOp: tijdstip,
    });
    return [];
  }

  async #toewijzing(
    opslag: Jeugdwerkopslag,
    aanvraag: Aanvraagdeel,
    inhoud: Besluitinhoud,
    vastgelegd: Aanbod | null,
    toegewezenOp: string,
    toewijzingsnummer: number,
  ): Promise<Aanbiedertoewijzing | undefined> {
    const product =
      vastgelegd ??
      (inhoud.aanbieder === null
        ? undefined
        : await opslag.jeugdproduct(aanvraag.voorziening, inhoud.aanbieder, inhoud.ingangsdatum));
    const bij = { id: this.nieuwId(), aanvraag: aanvraag.id, toewijzingsnummer, toegewezenOp };
    return product && maakAanbiedertoewijzing(bij, product, inhoud);
  }

  async #xml(
    opslag: Jeugdwerkopslag,
    gemeente: GemeenteId,
    aanvraag: Aanvraagdeel,
    toewijzing: Aanbiedertoewijzing,
    telefoonOuder: string | null,
    tijdstip: string,
    identificatie: string,
  ): Promise<{ readonly xml: string } | { readonly ontbreekt: readonly Berichtgebrek[] }> {
    const afzender = await opslag.gemeentecode();
    // Alleen de AGB-code van de aanbieder: het product ligt al vast in de toewijzing.
    const ontvanger = await opslag.agbCodeVan(toewijzing.aanbieder);
    if (afzender === null || ontvanger === undefined) return { ontbreekt: ['gemeente niet ingesteld'] };
    const bsnKind = await opslag.bsnVan(aanvraag.jeugdige);
    if (bsnKind === null) throw new Error('Een jeugdige zonder BSN in de administratie');
    const bsnOuder = await opslag.bsnVan(aanvraag.aanvrager);
    const uitDeBrp = async (bsn: string | null) =>
      bsn === null ? undefined : voorBericht(await this.brp.bevraag(gemeente, parseBsn(bsn)));
    const opgesteld = stelToewijzingsberichtOp(
      toewijzing,
      { afzender, ontvanger, identificatie, dagtekening: dagInNederland(tijdstip) },
      {
        kind: { bsn: bsnKind, gegevens: await uitDeBrp(bsnKind) },
        ouder: { bsn: bsnOuder, gegevens: await uitDeBrp(bsnOuder) },
        telefoonOuder,
      },
    );
    if ('ontbreekt' in opgesteld) return opgesteld;
    try {
      return { xml: this.formaat.maakToewijzingsbericht(opgesteld.bericht) };
    } catch (fout) {
      if (!(fout instanceof OngeldigBericht)) throw fout;
      return { ontbreekt: ['bericht niet geldig'] };
    }
  }
}

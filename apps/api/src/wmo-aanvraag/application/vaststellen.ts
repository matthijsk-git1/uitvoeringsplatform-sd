import type { AuditRegel } from '../../audit/audittrail.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../wmo-melding/application/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import type { Doel } from '../../wmo-melding/domain/doel.js';
import { meldingsdatumUit } from '../../wmo-melding/domain/meldingsdatum.js';
import {
  type Beschikkingbericht,
  bepaalBezwaartermijn,
  ontbreektVoorVaststellen,
  redenNietVaststellen,
  stelBeschikkingOp,
} from '../domain/beschikking.js';
import { bepaalBeslistermijn, binnenBeslistermijn } from '../domain/beslistermijn.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type { Beschikkingtransacties } from './beschikkingopslag.js';
import { isBesluitvormer } from './besluiten.js';
import { BeschikkingGeweigerd, blokkenVoor, GeenRol, inhoudVan, leesDossier, StandVeranderd } from './dossier.js';

// R-030 Vaststellen en bekendmaken (docs/context/wmo-aanvraag/regels.md; besluiten-briefing-e.md punt 4, 6 en 9; PL4,
// PL5; ADR-0037). Eén handeling, door een medewerker met de rol `besluitvormer`, met het doel `besluit nemen`; op rol
// en doel, zonder toewijzing. Wie voorbereidde of toetste, doet er niet toe (PL5).
// Het systeem toetst in deze volgorde en weigert bij de eerste die niet klopt, elk met de auditregel `vaststellen en
// bekendmaken geweigerd`:
//   1. de rol `besluitvormer` (403);
//   2. er is een aangeboden conceptbeschikking, en waar de gemeente toetst is ze goedgekeurd en daarna niet veranderd
//      (422);
//   3. elk verplicht deel is er, ook de functie en het mandaatbesluit uit de configuratie (422 met wat ontbreekt);
//   4. de cliënt stemde in met berichten via het portaal (422 `bekendmaken per post is nog niet mogelijk`; B-007 art.
//      2:8).
// Een onbekende aanvraag is 404; een beschikking die al is bekendgemaakt, of een andere versie dan de besluitvormer
// zag, is 409. Slaagt het, dan in één transactie, na de lock op de melding (ADR-0033): de beschikking als
// momentopname, het bericht `beschikking` voor de cliënt, de melding naar `afgerond` (R-004) en precies één
// auditregel. De toewijzing voor de aanbieder (R-031) volgt in fase C.

const DOEL: Doel = 'besluit nemen';
const HANDELING = 'vaststellen en bekendmaken';

/** Het antwoord op vaststellen en bekendmaken: vaste velden, zonder de tekst van de beschikking. */
export interface Bekendgemaakt {
  /** Het ID van de aanvraag. */
  readonly aanvraag: string;
  /** Het zaaknummer. */
  readonly melding: string;
  readonly stand: 'bekendgemaakt';
  /** De dag van bekendmaken in Nederlandse tijd. */
  readonly dagtekening: string;
  /** ISO-tijdstip. */
  readonly bekendgemaaktOp: string;
  /** Het einde van de beslistermijn (R-026) en of de beschikking daarbinnen is bekendgemaakt; afgeleid (V-E26). */
  readonly uitersteDatum: string;
  readonly binnenBeslistermijn: boolean;
}

export const BEKENDGEMAAKT_VELDEN = [
  'aanvraag',
  'melding',
  'stand',
  'dagtekening',
  'bekendgemaaktOp',
  'uitersteDatum',
  'binnenBeslistermijn',
] as const satisfies readonly (keyof Bekendgemaakt)[];

type Uitkomst = { readonly gelukt: Bekendgemaakt } | { readonly weigering: Error };

export class BeschikkingVaststellen {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een nieuw ID voor het bericht. */
    private readonly nieuwId: () => string,
  ) {}

  async stelVast(
    medewerker: Medewerker,
    aanvraagId: string,
    invoer: { readonly versie?: number | undefined },
  ): Promise<Bekendgemaakt> {
    const tijdstip = this.nu();
    const { gemeente } = medewerker;
    const regel = (handeling: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype: 'beschikking',
      objectId: aanvraagId,
      doel: DOEL,
    });
    const weigerBuitenDeLock = async (fout: Error): Promise<never> => {
      await this.transacties.binnen(gemeente, (opslag) => opslag.schrijfAudit(regel(`${HANDELING} geweigerd`)));
      throw fout;
    };
    // 1. De rol (ADR-0037, optie 3A: ook deze weigering in de audit).
    if (!isBesluitvormer(medewerker)) return weigerBuitenDeLock(new GeenRol());
    // De lock staat op de melding; welke dat is, zegt de aanvraag. Die verandert nooit (R-025), dus lezen vóór de
    // lock is veilig; al het andere wordt na de lock gelezen.
    const bekend: OpgeslagenAanvraag | undefined = await this.transacties.binnen(gemeente, (opslag) =>
      opslag.aanvraag(aanvraagId),
    );
    if (bekend === undefined) return weigerBuitenDeLock(new MeldingNietGevonden());

    const resultaat = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Uitkomst> => {
          await opslag.vergrendelMelding(bekend.melding);
          const gedaan = await (async (): Promise<Uitkomst> => {
            const dossier = await leesDossier(opslag, bekend);
            if (dossier === undefined) return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld') };
            if (dossier.stand === 'bekendgemaakt') return { weigering: new StandVeranderd('al bekendgemaakt') };
            // 2. Aangeboden, en waar de gemeente toetst goedgekeurd en daarna niet veranderd.
            const reden = redenNietVaststellen(dossier.stand);
            if (reden !== null || dossier.laatste === undefined) {
              return { weigering: new BeschikkingGeweigerd(reden ?? 'niet aangeboden') };
            }
            if (invoer.versie !== dossier.laatste.volgnummer) {
              return { weigering: new StandVeranderd('concept veranderd') };
            }
            // 3. Elk verplicht deel.
            const inhoud = inhoudVan(dossier.laatste);
            const ontbreekt = ontbreektVoorVaststellen(inhoud, dossier.instelling);
            if (ontbreekt.length > 0) return { weigering: new BeschikkingGeweigerd('onvolledig', ontbreekt) };
            // 4. De instemming met berichten via het portaal (B-007 art. 2:8); per post kan nog niet.
            const cliënt = await opslag.cliëntVan(bekend.melding);
            if (cliënt === undefined) return { weigering: new BeschikkingGeweigerd('geen cliënt bij de melding') };
            if (!(await opslag.heeftInstemming(cliënt))) {
              return { weigering: new BeschikkingGeweigerd('bekendmaken per post is nog niet mogelijk') };
            }

            const dagtekening = meldingsdatumUit(tijdstip);
            const verslag = await opslag.laatsteVerstrekteVersie(bekend.melding);
            const tekst = stelBeschikkingOp(blokkenVoor(gemeente, dossier, verslag), inhoud, dagtekening);
            if (tekst === undefined) throw new Error('Een volledige conceptbeschikking gaf geen beschikking');
            const bezwaarTot = bepaalBezwaartermijn(dagtekening).laatsteDag;
            const bericht: Beschikkingbericht = { ...tekst, bezwaarTot };

            await opslag.voegBeschikkingToe(bekend.melding, bekend.id, {
              volgnummer: dossier.laatste.volgnummer,
              inhoud: tekst,
              sjabloonversie: tekst.sjabloonversie,
              toets: dossier.instelling.toets,
              dagtekening,
              bekendgemaaktOp: tijdstip,
              vastgesteldDoor: medewerker.id,
            });
            await opslag.voegAanvraagberichtToe({
              id: this.nieuwId(),
              persoon: cliënt,
              melding: bekend.melding,
              soort: 'beschikking',
              inhoud: bericht,
              toegankelijkOp: tijdstip,
              bezwaarTot,
            });
            await opslag.rondAf(bekend.melding);
            await opslag.schrijfAudit(regel(HANDELING));
            const einde = bepaalBeslistermijn(bekend.aanvraagdatum).einddatum;
            return {
              gelukt: {
                aanvraag: bekend.id,
                melding: bekend.melding,
                stand: 'bekendgemaakt',
                dagtekening,
                bekendgemaaktOp: tijdstip,
                uitersteDatum: einde,
                binnenBeslistermijn: binnenBeslistermijn(dagtekening, einde).binnenTermijn,
              },
            };
          })();
          if ('weigering' in gedaan) await opslag.schrijfAudit(regel(`${HANDELING} geweigerd`));
          return gedaan;
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${HANDELING} bezet`)),
    );
    if ('gelukt' in resultaat) return resultaat.gelukt;
    throw resultaat.weigering;
  }
}

import type { AuditRegel } from '../../audit/audittrail.js';
import type { Brp } from '../../personen/application/brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { meldingsdatumUit } from '../../wmo-melding/domain/meldingsdatum.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import { KETENVERZENDER } from '../../berichtenverkeer/application/verzendproces.js';
import {
  type Beschikkingbericht,
  bepaalBezwaartermijn,
  ontbreektVoorVaststellen,
  redenNietVaststellen,
  stelBeschikkingOp,
} from '../domain/beschikking.js';
import { zagLaatsteVerslag } from '../domain/conceptbeschikking.js';
import { binnenBeslistermijn } from '../domain/beslistermijn.js';
import { type CliëntVoorBericht, maakToewijzing, stelToewijzingsberichtOp } from '../domain/toewijzing.js';
import type { Berichtenformaat } from './berichtenformaat.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type { Beschikkingtransacties } from './beschikkingopslag.js';
import { isBesluitvormer } from './besluiten.js';
import {
  BeschikkingGeweigerd,
  beslistermijnOmTeTonen,
  blokkenVoor,
  GeenRol,
  type GezieneVersies,
  inhoudVan,
  leesDossier,
  StandVeranderd,
} from './dossier.js';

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
// Een onbekende aanvraag is 404; een beschikking die al is bekendgemaakt, een aanbieding die is vervallen door een
// nieuwe versie van het verslag (R-028), of een andere versie van het concept of het verslag dan de besluitvormer zag,
// is 409. Slaagt het, dan in één transactie, na de lock op de melding (ADR-0033): de beschikking als
// momentopname, het bericht `beschikking` voor de cliënt, de melding naar `afgerond` (R-004) en precies één
// auditregel van de besluitvormer.
//
// R-031 De toewijzing naar de aanbieder (ADR-0038, optie 1A, 2A en 3A): in dezelfde transactie maakt de systeemactor
// `ketenverzender` één toewijzing met één toewijzingsnummer en, tenzij de consulent "niet via het berichtenverkeer"
// zette (B-002 OP003), één toewijzingsbericht in de uitgaande wachtrij: de XML, getoetst tegen de XSD, als
// momentopname. Daarvoor één auditregel `toewijzen` met het doel `levering door aanbieder`. De naam, het geslacht en
// het adres van de cliënt komen op dat moment uit de BRP (K6); de auditregel `toewijzen` dekt die bevraging.
// Daarvoor twee toetsen erbij, na de vier hierboven:
//   5. de gemeente heeft een gemeentecode en een product met een aanbieder bij de voorziening (422 `gemeente niet
//      ingesteld`);
//   6. gaat de toewijzing met een bericht: de cliënt heeft een BSN en de BRP kent hem (422 `cliënt zonder BSN` of
//      `cliënt niet in de BRP`) [P]: zonder die gegevens is er geen geldig bericht, en vóór bekendmaking gaat er niets
//      uit; [Q] in R-031.
// Is de XML toch niet geldig tegen de XSD, dan is dat een fout in de code en mislukt het bekendmaken als geheel
// (500; ADR-0038, optie 3A): er is dan geen beschikking en geen toewijzing.

const DOEL: Doel = 'besluit nemen';
const HANDELING = 'vaststellen en bekendmaken';

const DOEL_TOEWIJZEN: Doel = 'levering door aanbieder';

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
  /**
   * Het einde van de beslistermijn (R-026) en of de beschikking daarbinnen is bekendgemaakt; afgeleid (GC-154). Beide
   * null als het einde niet te bepalen is (ADR-0015, aanvulling 2026-12-22).
   */
  readonly uitersteDatum: string | null;
  readonly binnenBeslistermijn: boolean | null;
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
    /** Een nieuw ID: voor het bericht aan de cliënt, de toewijzing en het bericht in de wachtrij. */
    private readonly nieuwId: () => string,
    private readonly brp: Brp,
    private readonly formaat: Berichtenformaat,
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    eis(KETENVERZENDER, DOEL_TOEWIJZEN);
  }

  async stelVast(medewerker: Medewerker, aanvraagId: string, invoer: GezieneVersies): Promise<Bekendgemaakt> {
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
            if (dossier.stand === 'aanbieding vervallen') return { weigering: new StandVeranderd('verslag veranderd') };
            // 2. Aangeboden, en waar de gemeente toetst goedgekeurd en daarna niet veranderd.
            const reden = redenNietVaststellen(dossier.stand);
            if (reden !== null || dossier.laatste === undefined) {
              return { weigering: new BeschikkingGeweigerd(reden ?? 'niet aangeboden') };
            }
            if (invoer.versie !== dossier.laatste.volgnummer) {
              return { weigering: new StandVeranderd('concept veranderd') };
            }
            if (!zagLaatsteVerslag(invoer.verslagversie, dossier.verslag?.versie)) {
              return { weigering: new StandVeranderd('verslag veranderd') };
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

            // 5. De configuratie voor de toewijzing (R-031).
            const product = await opslag.productBij(bekend.voorziening.id);
            const { gemeentecode } = dossier.instelling;
            if (product === undefined || gemeentecode === null) {
              return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld') };
            }
            // 6. Met een bericht: de cliënt zoals de BRP hem nu kent (K6). Zonder bericht wordt de BRP niet bevraagd.
            let cliëntInBericht: CliëntVoorBericht | undefined;
            if (inhoud.redenNietViaBerichtenverkeer === null) {
              const nummer = await opslag.bsnVan(cliënt);
              if (nummer === undefined) return { weigering: new BeschikkingGeweigerd('cliënt zonder BSN') };
              const bsn = parseBsn(nummer);
              const persoon = await this.brp.bevraag(gemeente, bsn);
              if (persoon === undefined) return { weigering: new BeschikkingGeweigerd('cliënt niet in de BRP') };
              cliëntInBericht = {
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
            }

            const dagtekening = meldingsdatumUit(tijdstip);
            const tekst = stelBeschikkingOp(blokkenVoor(gemeente, dossier), inhoud, dagtekening);
            if (tekst === undefined) throw new Error('Een volledige conceptbeschikking gaf geen beschikking');
            // De inwoner krijgt deze datum: buiten de feestdagentabel een fout, geen gok, en er verandert niets (ADR-0015).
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

            // R-031: de toewijzing, en het bericht in de wachtrij. Vóór dit punt is er niets voor de aanbieder.
            const toewijzing = maakToewijzing({
              id: this.nieuwId(),
              aanvraag: bekend.id,
              melding: bekend.melding,
              toewijzingsnummer: await opslag.volgendToewijzingsnummer(),
              product,
              bekendgemaaktOp: tijdstip,
              inhoud,
            });
            if (toewijzing === undefined) throw new Error('Een volledige conceptbeschikking gaf geen toewijzing');
            await opslag.voegToewijzingToe(toewijzing);
            if (cliëntInBericht !== undefined) {
              const identificatie = await opslag.volgendeBerichtidentificatie();
              const bericht301 = stelToewijzingsberichtOp({
                toewijzing,
                gemeentecode,
                agbCode: product.agbCode,
                identificatie,
                cliënt: cliëntInBericht,
              });
              if (bericht301 === undefined) throw new Error('Een toewijzing via het berichtenverkeer gaf geen bericht');
              await opslag.voegUitgaandBerichtToe(bekend.melding, {
                id: this.nieuwId(),
                toewijzing: toewijzing.id,
                soort: 'WMO301',
                identificatie,
                dagtekening,
                aanleiding: 'bekendmaking',
                // Gooit `OngeldigBericht` als de XML niet geldig is tegen de XSD: dan mislukt de hele transactie.
                inhoud: this.formaat.maakToewijzingsbericht(bericht301),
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
            const einde = beslistermijnOmTeTonen(bekend.aanvraagdatum).einddatum;
            return {
              gelukt: {
                aanvraag: bekend.id,
                melding: bekend.melding,
                stand: 'bekendgemaakt',
                dagtekening,
                bekendgemaaktOp: tijdstip,
                uitersteDatum: einde,
                binnenBeslistermijn: einde === null ? null : binnenBeslistermijn(dagtekening, einde).binnenTermijn,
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

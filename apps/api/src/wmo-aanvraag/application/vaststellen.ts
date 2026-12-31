import type { AuditRegel } from '../../audit/audittrail.js';
import type { Brp } from '../../personen/application/brp.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { meldingsdatumUit } from '../../wmo-melding/domain/meldingsdatum.js';
import { eisDoel, type Rol } from '../../autorisatie/domain/rol-doel.js';
import {
  type Beschikkingbericht,
  bepaalBezwaartermijn,
  ontbreektVoorVaststellen,
  redenNietVaststellen,
  stelBeschikkingOp,
} from '../domain/beschikking.js';
import { isEigenZaak, zagLaatsteVerslag } from '../domain/conceptbeschikking.js';
import type { Berichtenformaat } from './berichtenformaat.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type { Beschikkingtransacties } from './beschikkingopslag.js';
import { isBesluitvormer } from './besluiten.js';
import {
  BeschikkingGeweigerd,
  blokkenVoor,
  GeenRol,
  type GezieneVersies,
  inhoudVan,
  kanaalVan,
  leesDossier,
  nietMeerTeWijzigen,
  opTijd,
  StandVeranderd,
  termijnVan,
} from './dossier.js';
import { ToewijzingBijBekendmaken } from './toewijzing-bij-bekendmaken.js';

// R-030 Vaststellen en bekendmaken (docs/context/wmo-aanvraag/regels.md; besluiten-briefing-e.md punt 4, 6 en 9; PL4,
// PL5; ADR-0037). Door een medewerker met de rol `besluitvormer`, met het doel `besluit nemen`; op rol en doel, zonder
// toewijzing. Wie toetste, mag ook vaststellen (PL5); wie het verslag of het concept schreef niet, tenzij de gemeente dat toestaat
// (aanvulling 2026-12-24, AUD-032).
// Het systeem toetst in deze volgorde en weigert bij de eerste die niet klopt, elk met de auditregel `vaststellen en
// bekendmaken geweigerd`:
//   1. de rol `besluitvormer` (403);
//   2. er is een aangeboden conceptbeschikking, en waar de gemeente toetst is ze goedgekeurd en daarna niet veranderd
//      (422);
//   3. niet de eigen zaak (422 `eigen zaak`);
//   4. elk verplicht deel is er, ook de functie en het mandaatbesluit uit de configuratie (422 met wat ontbreekt);
//   5. bij een toekenning: de toewijzing naar de aanbieder kan (R-031; `toewijzing-bij-bekendmaken.ts`). Een afwijzing (R-088) en niet behandelen (R-090) hebben er geen.
// Een onbekende aanvraag is 404; een beschikking die al is vastgesteld of bekendgemaakt, een aanbieding die is vervallen
// door een nieuwe versie van het verslag of een andere toets of ondertekening van de gemeente (R-028), of een andere versie van het concept of het verslag dan de
// besluitvormer zag, is 409.
// Stemde de cliënt in met berichten via het portaal (B-007 art. 2:8), dan is vaststellen ook bekendmaken: in één
// transactie, na de lock op de melding (ADR-0033), de beschikking als momentopname, het bericht `beschikking` voor de
// cliënt, de melding naar `afgerond` (R-004), de toewijzing en precies één auditregel van de besluitvormer. Stemde hij
// niet in, dan staat de tekst vast en moet de brief nog op de post: de consulent verstuurt hem en legt de dag vast
// (`beschikking-per-post.ts`; ADR-0037, aanvulling 2026-12-23). De auditregel is dan `vaststellen`. De toets op de
// toewijzing loopt ook dan al hier: na het versturen valt er niets meer te herstellen.

const DOEL: Doel = 'besluit nemen';
const ROL: Rol = 'besluitvormer';
const HANDELING = 'vaststellen en bekendmaken';
const VASTSTELLEN = 'vaststellen';

/** Het antwoord op vaststellen: vaste velden, zonder de tekst van de beschikking. */
export interface Vastgesteld {
  /** Het ID van de aanvraag. */
  readonly aanvraag: string;
  readonly melding: string;
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  readonly stand: 'vastgesteld, nog te versturen' | 'bekendgemaakt';
  /** De dag van vaststellen in Nederlandse tijd. */
  readonly dagtekening: string;
  /** ISO-tijdstip; null als de brief nog op de post moet. */
  readonly bekendgemaaktOp: string | null;
  /** Het einde van de beslistermijn (R-026); null als het niet te bepalen is (ADR-0015, aanvulling 2026-12-22). */
  readonly uitersteDatum: string | null;
  /** Is de beschikking daarbinnen bekendgemaakt (GC-154)? Null zonder uiterste datum en zolang dat nog moet. */
  readonly binnenBeslistermijn: boolean | null;
}

export const VASTGESTELD_VELDEN = [
  'aanvraag',
  'melding',
  'zaaknummer',
  'stand',
  'dagtekening',
  'bekendgemaaktOp',
  'uitersteDatum',
  'binnenBeslistermijn',
] as const satisfies readonly (keyof Vastgesteld)[];

type Uitkomst = { readonly gelukt: Vastgesteld } | { readonly weigering: Error };

export class BeschikkingVaststellen {
  readonly #toewijzing: ToewijzingBijBekendmaken;

  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een nieuw ID: voor het bericht aan de cliënt, de toewijzing en het bericht in de wachtrij. */
    private readonly nieuwId: () => string,
    /** Welke versie van het programma draait; komt bij de beschikking te staan (AUD-073). */
    private readonly programmaversie: string,
    brp: Brp,
    formaat: Berichtenformaat,
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    this.#toewijzing = new ToewijzingBijBekendmaken(nieuwId, brp, formaat, eis);
  }

  async stelVast(medewerker: Medewerker, aanvraagId: string, invoer: GezieneVersies): Promise<Vastgesteld> {
    const tijdstip = this.nu();
    const dagtekening = meldingsdatumUit(tijdstip);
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
            const dossier = await leesDossier(opslag, bekend, dagtekening);
            if (dossier === undefined) return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld') };
            const vast = nietMeerTeWijzigen(dossier);
            if (vast !== undefined) return { weigering: vast };
            if (dossier.vervallenDoor !== null) return { weigering: new StandVeranderd(dossier.vervallenDoor) };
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
            // 3. Niet wie het verslag of het concept schreef, tenzij de gemeente dat uitdrukkelijk toestaat.
            const schrijvers = [...dossier.voorbereiders, ...(await opslag.verslagauteurs(bekend.melding))];
            if (!dossier.instelling.voorbereiderMagVaststellen && isEigenZaak(medewerker.id, schrijvers)) {
              return { weigering: new BeschikkingGeweigerd('eigen zaak') };
            }
            // 4. Elk verplicht deel.
            const inhoud = inhoudVan(dossier.laatste);
            const ontbreekt = ontbreektVoorVaststellen(inhoud, dossier.instelling);
            if (ontbreekt.length > 0) return { weigering: new BeschikkingGeweigerd('onvolledig', ontbreekt) };
            const cliënt = await opslag.cliëntVan(bekend.melding);
            if (cliënt === undefined) return { weigering: new BeschikkingGeweigerd('geen cliënt bij de melding') };
            // 5. De toewijzing kan.
            const toewijzing = await this.#toewijzing.toets(opslag, gemeente, dossier, cliënt, tijdstip);
            if ('weigering' in toewijzing) return toewijzing;

            const tekst = stelBeschikkingOp(
              blokkenVoor(gemeente, dossier),
              inhoud,
              dagtekening,
              dossier.nietBehandelen,
            );
            if (tekst === undefined) throw new Error('Een volledige conceptbeschikking gaf geen beschikking');
            const kanaal = await kanaalVan(opslag, dossier);
            const perPost = kanaal === 'post';
            await opslag.voegBeschikkingToe(bekend.melding, bekend.id, {
              volgnummer: dossier.laatste.volgnummer,
              inhoud: tekst,
              sjabloonversie: tekst.sjabloonversie,
              toets: dossier.instelling.toets,
              kanaal,
              dagtekening,
              vastgesteldOp: tijdstip,
              bekendgemaaktOp: perPost ? null : tijdstip,
              vastgesteldDoor: medewerker.id,
              programmaversie: this.programmaversie,
              rol: ROL,
            });
            await opslag.schrijfAudit(regel(perPost ? VASTSTELLEN : HANDELING));
            const termijn = termijnVan(dossier);
            const antwoord = {
              aanvraag: bekend.id,
              melding: bekend.melding,
              zaaknummer: dossier.zaaknummer,
              dagtekening,
              uitersteDatum: termijn.einddatum,
            };
            if (perPost) {
              const stand = 'vastgesteld, nog te versturen';
              return { gelukt: { ...antwoord, stand, bekendgemaaktOp: null, binnenBeslistermijn: null } };
            }

            // De inwoner krijgt deze datum: buiten de feestdagentabel een fout, geen gok, en er verandert niets (ADR-0015).
            const bezwaarTot = bepaalBezwaartermijn(dagtekening).laatsteDag;
            const bericht: Beschikkingbericht = { ...tekst, bezwaarTot };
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
            await this.#toewijzing.wijsToe(opslag, dossier, toewijzing.kan, tijdstip);
            return {
              gelukt: {
                ...antwoord,
                stand: 'bekendgemaakt',
                bekendgemaaktOp: tijdstip,
                binnenBeslistermijn: opTijd(dagtekening, termijn),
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

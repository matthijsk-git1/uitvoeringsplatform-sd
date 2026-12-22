import type { AuditRegel } from '../../audit/audittrail.js';
import type { Brp } from '../../personen/application/brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../wmo-melding/application/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { magBehandelen, type Medewerker } from '../../wmo-melding/application/poorten.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { meldingsdatumUit } from '../../wmo-melding/domain/meldingsdatum.js';
import { oordeelOpnieuwVersturen, toetsRedenNietOpnieuwVersturen } from '../domain/opnieuw-versturen.js';
import { stelToewijzingsberichtOp } from '../domain/toewijzing.js';
import type { Berichtenformaat } from './berichtenformaat.js';
import type { Beschikkingtransacties } from './beschikkingopslag.js';
import { BeschikkingGeweigerd } from './dossier.js';

// R-033 Opnieuw versturen (docs/context/wmo-aanvraag/regels.md; ADR-0038, optie 7A; concept-cases GC-168 en GC-169).
// De consulent aan wie de melding is toegewezen, vanuit een open taak `retourbericht` (R-032), met het doel `besluit
// voorbereiden` [A: de consulent handelt de eigen zaak af; `levering door aanbieder` blijft van de systeemactor].
// Eerst de lock op de melding (ADR-0033), dan toetsen, dan in één transactie:
//   - een nieuw bericht in de uitgaande wachtrij met een nieuwe identificatie en hetzelfde toewijzingsnummer (B-002
//     TR056, IV066), met de aanleiding `opnieuw versturen`. De app-rol leest de XML van het oude bericht niet (ADR-0038,
//     optie 3A): het nieuwe bericht wordt opnieuw gemaakt uit de toewijzing en de cliënt zoals de BRP hem nu kent
//     (K6), en getoetst tegen de XSD. [P] De dagtekening is de dag van deze handeling; de toewijzingsdatum en -tijd
//     blijven het tijdstip van bekendmaken;
//   - de taak afgehandeld;
//   - precies één auditregel `opnieuw versturen` op de toewijzing. Die dekt ook de bevraging van de BRP.
// De verstrekking zelf doet de ketenverzender, met een eigen auditregel (R-031).
// Weigeren, eerst de toegang (ADR-0020): geen toegang, een onbekende taak of een taak van een andere soort 404, op de
// melding; de taak is al afgehandeld of er is al een later bericht van de toewijzing 409 (GC-169); de cliënt zonder
// BSN of niet in de BRP, of de gemeente niet ingesteld 422. Elke weigering schrijft `opnieuw versturen geweigerd`;
// even bezet `opnieuw versturen bezet` (503).
// [P] Kwam er intussen toch een goedkeurend retourbericht (na een taak `uitgebleven`), dan is er niets te versturen:
// de taak wordt afgehandeld met de auditregel `taak afhandelen`, zonder nieuw bericht (besloten 2026-12-20).
//
// Afhandelen zonder opnieuw te versturen (ADR-0038, aanvulling 2026-12-20): dezelfde consulent, dezelfde taak en
// hetzelfde doel, met een verplichte reden. Er komt geen bericht bij; de taak is afgehandeld met de reden erbij, en er
// is precies één auditregel `taak afhandelen` op de taak. De reden staat niet in de audit. Weigeren: toegang, onbekende
// taak of andere soort 404; al afgehandeld 409; zonder reden of een te lange reden 422. Elke weigering schrijft
// `taak afhandelen geweigerd`; even bezet `taak afhandelen bezet` (503).

const DOEL: Doel = 'besluit voorbereiden';
const HANDELING = 'opnieuw versturen';
const AFHANDELEN = 'taak afhandelen';

/** De stand laat opnieuw versturen niet (meer) toe: 409. */
export class OpnieuwVersturenKanNiet extends Error {
  constructor(readonly reden: 'taak al afgehandeld' | 'al een bericht onderweg' | 'bericht nog niet verzonden') {
    super(reden);
    this.name = 'OpnieuwVersturenKanNiet';
  }
}

/** Het antwoord: vaste velden, niets van de cliënt of het bericht. */
export interface OpnieuwVerstuurd {
  readonly taak: string;
  readonly status: 'afgehandeld';
  /** False als de aanbieder het bericht intussen toch goedkeurde: dan is er geen nieuw bericht gemaakt. */
  readonly opnieuwVerstuurd: boolean;
}

export const OPNIEUW_VERSTUURD_VELDEN = [
  'taak',
  'status',
  'opnieuwVerstuurd',
] as const satisfies readonly (keyof OpnieuwVerstuurd)[];

type Uitkomst = { readonly gelukt: OpnieuwVerstuurd } | { readonly weigering: Error };

export class ToewijzingOpnieuwVersturen {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een nieuw ID voor het bericht in de wachtrij. */
    private readonly nieuwId: () => string,
    private readonly brp: Brp,
    private readonly formaat: Berichtenformaat,
  ) {}

  async verstuurOpnieuw(medewerker: Medewerker, melding: string, taak: string): Promise<OpnieuwVerstuurd> {
    const tijdstip = this.nu();
    const { gemeente } = medewerker;
    const regel = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Uitkomst> => {
          // De weigering in dezelfde transactie; die commit, want er gaat geen fout door.
          const weiger = async (weigering: Error, objecttype: string, objectId: string): Promise<Uitkomst> => {
            await opslag.schrijfAudit(regel(`${HANDELING} geweigerd`, objecttype, objectId));
            return { weigering };
          };
          if (!magBehandelen(medewerker, await opslag.vergrendelMelding(melding), DOEL)) {
            return weiger(new MeldingNietGevonden(), 'melding', melding);
          }
          const gevonden = await opslag.retourtaak(melding, taak);
          const toewijzing = await opslag.toewijzingBij(melding);
          if (gevonden === undefined || toewijzing === undefined) {
            return weiger(new MeldingNietGevonden(), 'melding', melding);
          }
          if (gevonden.afgehandeld) {
            return weiger(new OpnieuwVersturenKanNiet('taak al afgehandeld'), 'toewijzing', toewijzing.id);
          }
          // Een taak `niet verzonden` (R-032): de verzender biedt dat bericht zelf opnieuw aan; een tweede bericht
          // ernaast zou de aanbieder dubbel bereiken zodra het transport weer werkt (R-033).
          if (gevonden.aanleiding === 'niet verzonden') {
            return weiger(new OpnieuwVersturenKanNiet('bericht nog niet verzonden'), 'toewijzing', toewijzing.id);
          }
          const oordeel = oordeelOpnieuwVersturen(await opslag.berichtenVan(toewijzing.id), gevonden.uitgaandBericht);
          if (oordeel === 'al een bericht onderweg') {
            return weiger(new OpnieuwVersturenKanNiet(oordeel), 'toewijzing', toewijzing.id);
          }
          if (oordeel === 'intussen goedgekeurd') {
            await opslag.handelTaakAf(melding, taak, medewerker.id, tijdstip);
            await opslag.schrijfAudit(regel(AFHANDELEN, 'taak', taak));
            return { gelukt: { taak, status: 'afgehandeld', opnieuwVerstuurd: false } };
          }

          // De configuratie en de cliënt, zoals bij het bekendmaken (R-031, toets 5 en 6).
          const gemeentecode = (await opslag.instelling())?.gemeentecode ?? null;
          const agbCode = await opslag.agbCodeVan(toewijzing.aanbieder);
          if (gemeentecode === null || agbCode === undefined) {
            return weiger(new BeschikkingGeweigerd('gemeente niet ingesteld'), 'toewijzing', toewijzing.id);
          }
          const cliënt = await opslag.cliëntVan(melding);
          const nummer = cliënt === undefined ? undefined : await opslag.bsnVan(cliënt);
          if (nummer === undefined) {
            return weiger(new BeschikkingGeweigerd('cliënt zonder BSN'), 'toewijzing', toewijzing.id);
          }
          const bsn = parseBsn(nummer);
          const persoon = await this.brp.bevraag(gemeente, bsn);
          if (persoon === undefined) {
            return weiger(new BeschikkingGeweigerd('cliënt niet in de BRP'), 'toewijzing', toewijzing.id);
          }

          const identificatie = await opslag.volgendeBerichtidentificatie();
          const dagtekening = meldingsdatumUit(tijdstip);
          const bericht = stelToewijzingsberichtOp({
            toewijzing,
            gemeentecode,
            agbCode,
            identificatie,
            dagtekening,
            cliënt: {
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
            },
          });
          // Een toewijzing "niet via het berichtenverkeer" heeft geen bericht en dus nooit een taak `retourbericht`.
          if (bericht === undefined) throw new Error('Een taak retourbericht bij een toewijzing zonder bericht');
          await opslag.voegUitgaandBerichtToe(melding, {
            id: this.nieuwId(),
            toewijzing: toewijzing.id,
            soort: 'WMO301',
            identificatie,
            dagtekening,
            aanleiding: 'opnieuw versturen',
            // Gooit `OngeldigBericht` als de XML niet geldig is tegen de XSD: dan mislukt de hele transactie.
            inhoud: this.formaat.maakToewijzingsbericht(bericht),
            gemaaktOp: tijdstip,
          });
          await opslag.handelTaakAf(melding, taak, medewerker.id, tijdstip);
          await opslag.schrijfAudit(regel(HANDELING, 'toewijzing', toewijzing.id));
          return { gelukt: { taak, status: 'afgehandeld', opnieuwVerstuurd: true } };
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${HANDELING} bezet`, 'melding', melding)),
    );
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }

  /** De taak `retourbericht` afhandelen zonder nieuw bericht, met een reden die niet leeg mag zijn. */
  async handelAfZonderVersturen(
    medewerker: Medewerker,
    melding: string,
    taak: string,
    invoer: { readonly reden?: string | null | undefined },
  ): Promise<OpnieuwVerstuurd> {
    const tijdstip = this.nu();
    const { gemeente } = medewerker;
    const regel = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Uitkomst> => {
          const weiger = async (weigering: Error, objecttype: string, objectId: string): Promise<Uitkomst> => {
            await opslag.schrijfAudit(regel(`${AFHANDELEN} geweigerd`, objecttype, objectId));
            return { weigering };
          };
          if (!magBehandelen(medewerker, await opslag.vergrendelMelding(melding), DOEL)) {
            return weiger(new MeldingNietGevonden(), 'melding', melding);
          }
          const gevonden = await opslag.retourtaak(melding, taak);
          if (gevonden === undefined) return weiger(new MeldingNietGevonden(), 'melding', melding);
          if (gevonden.afgehandeld) return weiger(new OpnieuwVersturenKanNiet('taak al afgehandeld'), 'taak', taak);
          const getoetst = toetsRedenNietOpnieuwVersturen(invoer.reden);
          if ('fout' in getoetst) return weiger(new BeschikkingGeweigerd(getoetst.fout), 'taak', taak);
          await opslag.handelTaakAf(melding, taak, medewerker.id, tijdstip, getoetst.reden);
          await opslag.schrijfAudit(regel(AFHANDELEN, 'taak', taak));
          return { gelukt: { taak, status: 'afgehandeld', opnieuwVerstuurd: false } };
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${AFHANDELEN} bezet`, 'melding', melding)),
    );
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}

import { randomUUID } from 'node:crypto';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsVerstrekken } from '../domain/verslag.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { ConceptVeranderd, zelfdeBijgewerkt } from './concept-veranderd.js';
import { geenInstemming, NietVerstrekt } from './niet-verstrekt.js';
import { magBehandelen, type Medewerker } from './poorten.js';
import { type Versie, type Verslagtransacties, verslagbericht } from './verslagopslag.js';

// R-014 Verstrekken (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 1, 3, 5, 18;
// ADR-0028). B-001 art. 2.3.2 lid 8: het college verstrekt de cliënt een schriftelijke weergave van de
// uitkomsten van het onderzoek. De consulent aan wie de melding is toegewezen, accordeert door te
// verstrekken (punt 3). Het systeem legt een momentopname vast: de versie met haar zeven onderwerpen,
// die nooit meer verandert. Verstrekt op is het tijdstip waarop de versie in het portaal toegankelijk
// wordt (B-007 art. 2:19 onder b): in dezelfde transactie, dus meteen.
// Weigeren, eerst de toegang en dan de invoer:
// - geen toegang: 404 (ADR-0020);
// - geen verslag, een leeg onderwerp, of geen instemming van de cliënt met het portaal (B-007 art. 2:8):
//   422, een invoerfout (besluiten-briefing-c.md punt 9), met de reden als veld (NietVerstrekt; ADR-0028,
//   aanvulling 2026-11-14);
// - de zaak is gesloten: 409 (R-092 van wmo-aanvraag);
// - al verstrekt: 409; een nieuwe versie hoort bij een correctie (bouwstap D2);
// - het concept is opgeslagen na het `bijgewerkt` dat de consulent zag: 409 met de reden `concept veranderd`
//   (ConceptVeranderd; besluit B5, #257; ADR-0028, aanvulling 2026-12-04). Zo verstrekt niemand wat een ander
//   tabblad of een collega intussen opsloeg zonder het te hebben gezien (dreigingsmodel verslag T2).
// Elke weigering schrijft `verstrekken geweigerd`; op het verslag als dat er is, anders op de melding.
// Bij de versie ontstaat in dezelfde transactie een bericht `verslag` voor de cliënt, dat naar de versie verwijst; daarop
// volgt de kennisgeving (B-007 art. 2:10 lid 1; R-021; ADR-0028 en ADR-0031, aanvullingen 2026-12-06). Hoort bij
// `verstrekken`; geen eigen auditregel.
// Tegelijk (ADR-0033): de lock op de melding is de eerste stap. Een tweede poging wacht en krijgt dan 409,
// of 404 als de melding intussen is herverdeeld; altijd met een auditregel.

const DOEL: Doel = 'onderzoek';

/** Al verstrekt; een nieuwe versie komt met een correctie (D2). */
export class AlVerstrekt extends Error {
  constructor() {
    super('Het verslag is al verstrekt');
    this.name = 'AlVerstrekt';
  }
}

/** De zaak is gesloten (R-092 van wmo-aanvraag): eerst heropenen. */
export class ZaakGesloten extends Error {
  readonly reden = 'zaak gesloten';
  constructor() {
    super('De zaak is gesloten');
    this.name = 'ZaakGesloten';
  }
}

export interface Verstrekt extends Versie {
  readonly verslag: string;
}

/** Vaste velden van het antwoord (ADR-0024 P6, aanvulling 2026-12-03); een test bewaakt ze. */
export const VERSTREKT_VELDEN = [
  'verslag',
  'versie',
  'verstrektOp',
  'verstrektAan',
] as const satisfies readonly (keyof Verstrekt)[];

type Uitkomst = { readonly verstrekt: Verstrekt } | { readonly weigering: Error };

export class VerslagVerstrekken {
  constructor(
    private readonly transacties: Verslagtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurig ID voor het bericht bij de versie (KG11). */
    private readonly nieuwId: () => string = randomUUID,
  ) {}

  /** `bijgewerkt` is het tijdstip van het concept zoals de consulent het zag, of null als er toen niets was. */
  async verstrekken(medewerker: Medewerker, melding: string, bijgewerkt: string | null): Promise<Verstrekt> {
    const tijdstip = this.nu();
    const regel = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });

    const bezet = auditInNieuweTransactie(
      this.transacties,
      medewerker.gemeente,
      regel('verstrekken bezet', 'melding', melding),
    );
    // ADR-0033, aanvulling 2026-11-14: bij een lock_timeout een auditregel in een nieuwe transactie.
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst> => {
          const weiger = async (weigering: Error, objecttype: string, objectId: string): Promise<Uitkomst> => {
            await opslag.schrijfAudit(regel('verstrekken geweigerd', objecttype, objectId));
            return { weigering };
          };
          // ADR-0033: eerst de lock op de melding. Een tweede verstrekking wacht hier en ziet daarna de versie.
          const gegevens = await opslag.vergrendelMelding(melding);
          if (!magBehandelen(medewerker, gegevens, DOEL)) {
            return weiger(new MeldingNietGevonden(), 'melding', melding);
          }
          if (gegevens.gesloten === true) return weiger(new ZaakGesloten(), 'melding', melding);
          const verslag = await opslag.verslagVan(melding);
          const concept = verslag === undefined ? undefined : await opslag.concept(verslag);
          if (verslag === undefined || concept === undefined) {
            return weiger(new NietVerstrekt('er is nog geen verslag', { reden: 'geen verslag' }), 'melding', melding);
          }
          if ((await opslag.versies(verslag)).length > 0) return weiger(new AlVerstrekt(), 'verslag', verslag);
          if (!zelfdeBijgewerkt(bijgewerkt, concept.bijgewerkt)) {
            return weiger(new ConceptVeranderd(), 'verslag', verslag);
          }
          const toets = toetsVerstrekken(concept.onderwerpen);
          if (!toets.geldig) {
            return weiger(
              new NietVerstrekt(toets.fout, { reden: 'leeg onderwerp', leeg: toets.leeg }),
              'verslag',
              verslag,
            );
          }
          const cliënt = await opslag.cliëntVan(melding);
          if (cliënt === undefined || !(await opslag.heeftInstemming(cliënt))) {
            return weiger(geenInstemming(), 'verslag', verslag);
          }

          const versie: Versie = { versie: 1, verstrektOp: tijdstip, verstrektAan: cliënt };
          await opslag.voegVersieToe(verslag, versie, medewerker.id, concept.onderwerpen);
          await opslag.voegVerslagberichtToe(verslagbericht(this.nieuwId(), melding, verslag, versie));
          await opslag.schrijfAudit(regel('verstrekken', 'verslag', verslag));
          return {
            verstrekt: {
              verslag,
              versie: versie.versie,
              verstrektOp: versie.verstrektOp,
              verstrektAan: versie.verstrektAan,
            },
          };
        }),
      bezet,
    );

    if ('verstrekt' in uitkomst) return uitkomst.verstrekt;
    throw uitkomst.weigering;
  }
}

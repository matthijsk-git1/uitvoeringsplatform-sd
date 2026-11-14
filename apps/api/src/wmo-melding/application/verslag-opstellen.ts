import type { AuditRegel } from '../../audit/audittrail.js';
import { type Correctiestatus, correctiestatus } from '../domain/correctie.js';
import type { Doel } from '../domain/doel.js';
import {
  type Letter,
  ONDERWERPEN,
  type Onderwerp,
  type OnderwerpInvoer,
  type Stand,
  standVan,
  toetsConcept,
} from '../domain/verslag.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';
import { auditInNieuweTransactie, metAuditBijBezet } from './melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { magBehandelen, type Medewerker } from './poorten.js';
import type { GegevenReactie, OpgeslagenConcept, Versie, Verslagopslag, Verslagtransacties } from './verslagopslag.js';

// R-012 Het concept van het verslag (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 19;
// ADR-0028). Alleen de consulent aan wie de melding is toegewezen (T3), met doel `onderzoek`.
// - Lezen is een raadpleging: auditregel `raadplegen` met objecttype `verslag`. Is er nog geen verslag,
//   dan ziet de consulent alleen de zeven lege onderwerpen met de wettekst: geen persoonsgegevens, dus
//   geen auditregel.
// - Bijwerken vervangt het hele concept: een onderwerp dat niet wordt meegestuurd, wordt leeg. Eén
//   auditregel `verslag bijwerken` per keer opslaan, niet per onderwerp.
// - Weigeren (ADR-0020; besluiten-briefing-c.md punt 9): geen toegang `404`, een invoerfout `422`; beide
//   met een auditregel `raadplegen geweigerd` of `verslag bijwerken geweigerd` op de melding, want het
//   verslag hoort het antwoord niet te verraden.
// - Bijwerken neemt eerst de lock op de melding (ADR-0033). Is de melding net herverdeeld, dan ziet de
//   vorige consulent dat na de lock en krijgt hij 404 (T5).

const DOEL: Doel = 'onderzoek';

/** Een onderwerp zoals de consulent het ziet: met de letter, de wettekst als uitleg en de stand. */
export interface ConceptOnderwerp extends Onderwerp {
  readonly wettekst: string;
  readonly stand: Stand;
}

/** Een correctieverzoek bij een versie, met de uitkomst (R-017). De tekst van de cliënt nooit loggen. */
export interface CorrectieVoorDeConsulent {
  readonly id: string;
  readonly tekst: string;
  readonly ingediendOp: string;
  readonly status: Correctiestatus;
  readonly uitleg: string | null;
  readonly nieuweVersie: number | null;
}

/** Wat bij een verstrekte versie hoort: de laatste reactie en de correctieverzoeken. */
interface BijDeVersie {
  /** De laatste reactie van de cliënt op deze versie (R-015), of null. */
  readonly reactie: GegevenReactie | null;
  readonly correctieverzoeken: readonly CorrectieVoorDeConsulent[];
}

/** Een verstrekte versie; de laatste is `verstrekt`, eerdere zijn `vervangen` (besluiten-briefing-d.md punt 12). */
export interface VersieVoorDeConsulent extends Versie, BijDeVersie {
  readonly status: 'verstrekt' | 'vervangen';
}

export interface ConceptVoorDeConsulent {
  readonly melding: string;
  /** null als er nog geen verslag is. */
  readonly verslag: string | null;
  /** `concept` zolang er niets is verstrekt; afgeleid, niet opgeslagen (ADR-0028). */
  readonly status: 'concept' | 'verstrekt';
  readonly bijgewerkt: string | null;
  readonly onderwerpen: readonly ConceptOnderwerp[];
  readonly versies: readonly VersieVoorDeConsulent[];
}

function alleZeven(
  melding: string,
  opgeslagen: OpgeslagenConcept | undefined,
  versies: readonly (Versie & BijDeVersie)[] = [],
): ConceptVoorDeConsulent {
  const per = new Map<Letter, Onderwerp>((opgeslagen?.onderwerpen ?? []).map((o) => [o.letter, o]));
  return {
    melding,
    verslag: opgeslagen?.verslag ?? null,
    status: versies.length === 0 ? 'concept' : 'verstrekt',
    bijgewerkt: opgeslagen?.bijgewerkt ?? null,
    onderwerpen: ONDERWERPEN.map(({ letter, wettekst }) => {
      const inhoud = per.get(letter)?.inhoud ?? null;
      const nietVanToepassingReden = per.get(letter)?.nietVanToepassingReden ?? null;
      return {
        letter,
        wettekst,
        stand: standVan({ inhoud, nietVanToepassingReden }),
        inhoud,
        nietVanToepassingReden,
        herkomst: per.get(letter)?.herkomst ?? null,
      };
    }),
    versies: versies.map((v, i) => ({ ...v, status: i === versies.length - 1 ? 'verstrekt' : 'vervangen' })),
  };
}

const regel = (medewerker: Medewerker, handeling: string, objecttype: string, objectId: string): AuditRegel => ({
  actor: medewerker.id,
  actortype: 'medewerker',
  handeling,
  objecttype,
  objectId,
  doel: DOEL,
});

/** De versies met de laatste reactie en de correctieverzoeken bij elke versie. */
async function versiesMetReactie(opslag: Verslagopslag, verslag: string): Promise<(Versie & BijDeVersie)[]> {
  const verzoeken = await opslag.correctieverzoeken(verslag);
  return Promise.all(
    (await opslag.versies(verslag)).map(async (v) => ({
      ...v,
      reactie: (await opslag.laatsteReactie(verslag, v.versie)) ?? null,
      correctieverzoeken: verzoeken
        .filter((c) => c.versie === v.versie)
        .map((c) => ({
          id: c.id,
          tekst: c.tekst,
          ingediendOp: c.ingediendOp,
          status: correctiestatus(c.afhandeling),
          uitleg: c.afhandeling?.uitleg ?? null,
          nieuweVersie: c.afhandeling?.nieuweVersie ?? null,
        })),
    })),
  );
}

export class ConceptInzien {
  constructor(private readonly transacties: Verslagtransacties) {}

  async inzien(medewerker: Medewerker, melding: string): Promise<ConceptVoorDeConsulent> {
    const uitkomst = await this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      if (!magBehandelen(medewerker, await opslag.haalMelding(melding), DOEL)) {
        await opslag.schrijfAudit(regel(medewerker, 'raadplegen geweigerd', 'melding', melding));
        return undefined;
      }
      const verslag = await opslag.verslagVan(melding);
      if (verslag === undefined) return alleZeven(melding, undefined);
      await opslag.schrijfAudit(regel(medewerker, 'raadplegen', 'verslag', verslag));
      return alleZeven(melding, await opslag.concept(verslag), await versiesMetReactie(opslag, verslag));
    });
    if (uitkomst === undefined) throw new MeldingNietGevonden();
    return uitkomst;
  }
}

export class ConceptBijwerken {
  constructor(
    private readonly transacties: Verslagtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async bijwerken(
    medewerker: Medewerker,
    melding: string,
    invoer: readonly OnderwerpInvoer[],
  ): Promise<ConceptVoorDeConsulent> {
    const tijdstip = this.nu();
    // ADR-0033, aanvulling 2026-11-14: bij een lock_timeout een auditregel in een nieuwe transactie.
    const bezet = auditInNieuweTransactie(
      this.transacties,
      medewerker.gemeente,
      regel(medewerker, 'verslag bijwerken bezet', 'melding', melding),
    );
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(
          medewerker.gemeente,
          async (opslag): Promise<ConceptVoorDeConsulent | 'niet gevonden' | OngeldigeInvoer> => {
            const weiger = async <T>(weigering: T): Promise<T> => {
              await opslag.schrijfAudit(regel(medewerker, 'verslag bijwerken geweigerd', 'melding', melding));
              return weigering;
            };
            // ADR-0033: eerst de lock op de melding; daarna is de toewijzing vers.
            if (!magBehandelen(medewerker, await opslag.vergrendelMelding(melding), DOEL)) {
              return weiger('niet gevonden' as const);
            }
            const toets = toetsConcept(invoer);
            if (!toets.geldig) return weiger(new OngeldigeInvoer(toets.fout));

            const verslag = await opslag.maakVerslag(this.nieuwId(), melding);
            const zeven = alleZeven(
              melding,
              { verslag, bijgewerkt: tijdstip, bijgewerktDoor: medewerker.id, onderwerpen: toets.onderwerpen },
              await versiesMetReactie(opslag, verslag),
            );
            await opslag.bewaarConcept(
              verslag,
              tijdstip,
              medewerker.id,
              zeven.onderwerpen.map(({ letter, inhoud, nietVanToepassingReden, herkomst }) => ({
                letter,
                inhoud,
                nietVanToepassingReden,
                herkomst,
              })),
            );
            await opslag.schrijfAudit(regel(medewerker, 'verslag bijwerken', 'verslag', verslag));
            return zeven;
          },
        ),
      bezet,
    );
    if (uitkomst === 'niet gevonden') throw new MeldingNietGevonden();
    if (uitkomst instanceof OngeldigeInvoer) throw uitkomst;
    return uitkomst;
  }
}

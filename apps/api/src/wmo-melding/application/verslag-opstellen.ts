import { CLIËNT_VELDEN, type CliëntVanDeZaak, cliëntOmTeTonen } from './client-van-de-zaak.js';
import { ConceptVeranderd } from './concept-veranderd.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type MetZaakkop, zaakkopVan } from './zaakkop.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type Correctiestatus, correctiestatus } from '../domain/correctie.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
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
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { magBehandelen, type Medewerker, type MeldingGegevens } from './poorten.js';
import type { GegevenReactie, OpgeslagenConcept, Versie, Verslagopslag, Verslagtransacties } from './verslagopslag.js';

// R-012 Het concept van het verslag (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 19;
// ADR-0028). Alleen de consulent aan wie de melding is toegewezen (T3), met doel `onderzoek`.
// - Lezen is een raadpleging: auditregel `raadplegen` met objecttype `verslag`. Is er nog geen verslag,
//   dan ziet de consulent de zeven lege onderwerpen met de wettekst, en van wie de zaak is (R-052): daarom ook dan een
//   auditregel `raadplegen`, op de melding.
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
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  /** Van wie de zaak is (R-052). */
  readonly cliënt: CliëntVanDeZaak;
  /** null als er nog geen verslag is. */
  readonly verslag: string | null;
  /** `concept` zolang er niets is verstrekt; afgeleid, niet opgeslagen (ADR-0028). */
  readonly status: 'concept' | 'verstrekt';
  readonly conceptversie: number | null;
  readonly bijgewerkt: string | null;
  readonly onderwerpen: readonly ConceptOnderwerp[];
  readonly versies: readonly VersieVoorDeConsulent[];
}

/**
 * Vaste velden per deel van het concept (ADR-0024 P6, aanvulling 2026-12-03). De use case kiest elk veld zelf, ook
 * genest: wat de opslag nog meer meegeeft, komt niet in het antwoord. Een test bewaakt dat er geen veld bij komt.
 */
export const CONCEPT_VELDEN = {
  concept: [
    'melding',
    'zaaknummer',
    'cliënt',
    'verslag',
    'status',
    'conceptversie',
    'bijgewerkt',
    'onderwerpen',
    'versies',
  ],
  cliënt: CLIËNT_VELDEN,
  onderwerp: ['letter', 'wettekst', 'stand', 'inhoud', 'nietVanToepassingReden', 'herkomst'],
  versie: ['versie', 'verstrektOp', 'verstrektAan', 'reactie', 'correctieverzoeken', 'status'],
  reactie: ['verslag', 'oplossing', 'aanvraag', 'tijdstip'],
  correctie: ['id', 'tekst', 'ingediendOp', 'status', 'uitleg', 'nieuweVersie'],
} as const satisfies {
  readonly concept: readonly (keyof ConceptVoorDeConsulent)[];
  readonly cliënt: readonly (keyof CliëntVanDeZaak)[];
  readonly onderwerp: readonly (keyof ConceptOnderwerp)[];
  readonly versie: readonly (keyof VersieVoorDeConsulent)[];
  readonly reactie: readonly (keyof GegevenReactie)[];
  readonly correctie: readonly (keyof CorrectieVoorDeConsulent)[];
};

function alleZeven(
  melding: MeldingGegevens,
  cliënt: CliëntVanDeZaak,
  opgeslagen: OpgeslagenConcept | undefined,
  versies: readonly (Versie & BijDeVersie)[] = [],
): ConceptVoorDeConsulent {
  const per = new Map<Letter, Onderwerp>((opgeslagen?.onderwerpen ?? []).map((o) => [o.letter, o]));
  return {
    melding: melding.id,
    zaaknummer: melding.zaaknummer,
    cliënt,
    verslag: opgeslagen?.verslag ?? null,
    status: versies.length === 0 ? 'concept' : 'verstrekt',
    conceptversie: opgeslagen?.conceptversie ?? null,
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
    versies: versies.map((v, i) => ({
      versie: v.versie,
      verstrektOp: v.verstrektOp,
      verstrektAan: v.verstrektAan,
      reactie: v.reactie,
      correctieverzoeken: v.correctieverzoeken,
      status: i === versies.length - 1 ? 'verstrekt' : 'vervangen',
    })),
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

/** Alleen de antwoorden en het tijdstip van de reactie, niet wat de opslag er nog meer bij geeft. */
const alleenDeReactie = (r: GegevenReactie | undefined): GegevenReactie | null =>
  r === undefined ? null : { verslag: r.verslag, oplossing: r.oplossing, aanvraag: r.aanvraag, tijdstip: r.tijdstip };

/** De versies met de laatste reactie en de correctieverzoeken bij elke versie. */
async function versiesMetReactie(opslag: Verslagopslag, verslag: string): Promise<(Versie & BijDeVersie)[]> {
  const verzoeken = await opslag.correctieverzoeken(verslag);
  return Promise.all(
    (await opslag.versies(verslag)).map(async (v) => ({
      versie: v.versie,
      verstrektOp: v.verstrektOp,
      verstrektAan: v.verstrektAan,
      reactie: alleenDeReactie(await opslag.laatsteReactie(verslag, v.versie)),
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
  constructor(
    private readonly transacties: Verslagtransacties,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  /** Met de kop van de zaak op de peildatum; opslaan en verstrekken geven die niet. */
  async inzien(
    medewerker: Medewerker,
    melding: string,
    peildatum: Kalenderdatum = this.vandaag(),
  ): Promise<ConceptVoorDeConsulent & MetZaakkop> {
    const uitkomst = await this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      const gegevens = await opslag.haalMelding(melding);
      if (!magBehandelen(medewerker, gegevens, DOEL)) {
        await opslag.schrijfAudit(regel(medewerker, 'raadplegen geweigerd', 'melding', melding));
        return undefined;
      }
      const cliënt = cliëntOmTeTonen(await opslag.wieIsCliënt(melding));
      const zaakkop = zaakkopVan(gegevens, await opslag.termijnfeiten(melding), peildatum);
      const verslag = await opslag.verslagVan(melding);
      if (verslag === undefined) {
        await opslag.schrijfAudit(regel(medewerker, 'raadplegen', 'melding', melding));
        return { ...alleZeven(gegevens, cliënt, undefined), zaakkop };
      }
      await opslag.schrijfAudit(regel(medewerker, 'raadplegen', 'verslag', verslag));
      return {
        ...alleZeven(gegevens, cliënt, await opslag.concept(verslag), await versiesMetReactie(opslag, verslag)),
        zaakkop,
      };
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
    gezien: number | null,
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
          async (opslag): Promise<ConceptVoorDeConsulent | 'niet gevonden' | OngeldigeInvoer | ConceptVeranderd> => {
            const weiger = async <T>(weigering: T): Promise<T> => {
              await opslag.schrijfAudit(regel(medewerker, 'verslag bijwerken geweigerd', 'melding', melding));
              return weigering;
            };
            // ADR-0033: eerst de lock op de melding; daarna is de toewijzing vers.
            const gegevens = await opslag.vergrendelMelding(melding);
            if (!magBehandelen(medewerker, gegevens, DOEL)) {
              return weiger('niet gevonden' as const);
            }
            const bestaand = await opslag.verslagVan(melding);
            const huidig = bestaand === undefined ? undefined : await opslag.concept(bestaand);
            if ((huidig?.conceptversie ?? null) !== gezien) return weiger(new ConceptVeranderd());
            const toets = toetsConcept(invoer);
            if (!toets.geldig) return weiger(new OngeldigeInvoer(toets.fout));

            const verslag = bestaand ?? (await opslag.maakVerslag(this.nieuwId(), melding));
            const zeven = alleZeven(
              gegevens,
              cliëntOmTeTonen(await opslag.wieIsCliënt(melding)),
              {
                verslag,
                conceptversie: (gezien ?? 0) + 1,
                bijgewerkt: tijdstip,
                bijgewerktDoor: medewerker.id,
                onderwerpen: toets.onderwerpen,
              },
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
    if (uitkomst instanceof ConceptVeranderd || uitkomst instanceof OngeldigeInvoer) throw uitkomst;
    return uitkomst;
  }
}

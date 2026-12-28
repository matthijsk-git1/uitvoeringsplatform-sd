import type { GemeenteId } from '../../gemeente/gemeente.js';
import { type Correctiestatus, correctiestatus, toetsCorrectietekst } from '../domain/correctie.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { type ActorVanInwoner, actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { NieuwCorrectieverzoek, Verslagtransacties } from './verslagopslag.js';
import { type GelezenVersie, isVeranderd, VerslagVeranderd } from './verslag-veranderd.js';

// R-017 Correctie vragen en de afhandeling zien, in het portaal (docs/context/wmo-melding/regels.md;
// besluiten-briefing-d.md punt 8, 11, 12 en 16; ADR-0029). Alleen de cliënt, met doel `eigen zaak volgen`
// (grondslag B-001 art. 5.3.2: inzage en een verzoek om correctie).
// - Vragen kan op de laatste verstrekte versie. Het verzoek en een taak voor de consulent ontstaan samen,
//   met één auditregel `correctie vragen` op het verslag (GC-058). Het verslag zelf verandert niet.
// - Hetzelfde verzoek nog een keer (RG13, ADR-0046): met dezelfde sleutel, tekst en gelezen versie het antwoord van de eerste
//   keer, met een auditregel `correctie vragen herhaald`; anders `409`. De lock op de melding houdt twee verzoeken tegelijk uit
//   elkaar.
// - Inzien geeft de eigen tekst, de status en de uitleg van de consulent; de taak is intern (GC-061).
// Weigeren: niet de cliënt, geen verstrekte versie of een onbekend verzoek `404`; een lege of te lange
// tekst `422`; altijd met een auditregel. De tekst komt nooit in de audit of een foutmelding.

const DOEL: Doel = 'eigen zaak volgen';

export interface Gevraagd {
  readonly melding: string;
  readonly verslag: string;
  readonly versie: number;
  readonly correctieverzoek: string;
  readonly status: 'open';
  readonly ingediendOp: string;
}

export interface CorrectieVoorDeInwoner {
  readonly id: string;
  readonly melding: string;
  readonly versie: number;
  readonly tekst: string;
  readonly ingediendOp: string;
  readonly status: Correctiestatus;
  /** Bij `niet overgenomen` de uitleg van de consulent, anders null. */
  readonly uitleg: string | null;
  /** Bij `verwerkt` de nieuwe versie, anders null. */
  readonly nieuweVersie: number | null;
}

/**
 * Is de inwoner de cliënt bij de melding, met dit doel (standaard `eigen zaak volgen`)? Met de persoon (alleen als cliënt),
 * en wie de inwoner is in de audit: de persoon, of de inlog (ADR-0025, aanvulling 2026-11-12). Ook voor documenten (R-018).
 */
export async function alsCliënt(portaal: PortaalLezer, inwoner: Inwoner, melding: string, doel: Doel = DOEL) {
  const persoon = await portaal.persoonMetBsn(inwoner.gemeente, inwoner.bsn);
  const rollen = persoon === undefined ? [] : await portaal.rollenBij(inwoner.gemeente, melding, persoon);
  const isCliënt =
    inwoner.rollen.includes('inwoner') && toetsDoel(inwoner.rollen, doel).toegestaan && rollen.includes('cliënt');
  return { persoon: isCliënt ? persoon : undefined, wie: actorVanInwoner(inwoner, persoon) };
}

const regel = (wie: ActorVanInwoner, handeling: string, objecttype: string, objectId: string) => ({
  ...wie,
  handeling,
  objecttype,
  objectId,
  doel: DOEL,
});

const gevraagd = (melding: string, verzoek: NieuwCorrectieverzoek): Gevraagd => ({
  melding,
  verslag: verzoek.verslag,
  versie: verzoek.versie,
  correctieverzoek: verzoek.id,
  status: 'open',
  ingediendOp: verzoek.ingediendOp,
});

type Uitkomst<T> = { readonly gelukt: T } | { readonly weigering: Error };

export class CorrectieVragen {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Verslagtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async vragen(
    inwoner: Inwoner,
    melding: string,
    invoer: GelezenVersie & { readonly tekst?: string | undefined; readonly inzending?: string | undefined },
  ): Promise<Gevraagd> {
    const tijdstip = this.nu();
    const { persoon, wie } = await alsCliënt(this.portaal, inwoner, melding);

    // ADR-0033, aanvulling 2026-11-14: bij een lock_timeout een auditregel in een nieuwe transactie.
    const bezet = auditInNieuweTransactie(
      this.transacties,
      inwoner.gemeente,
      regel(wie, 'correctie vragen bezet', 'melding', melding),
    );
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(inwoner.gemeente, async (opslag): Promise<Uitkomst<Gevraagd>> => {
          // ADR-0033: eerst de lock op de melding, dan de laatste versie.
          await opslag.vergrendelMelding(melding);
          const verslag = await opslag.verslagVan(melding);
          const laatste = verslag === undefined ? undefined : (await opslag.versies(verslag)).at(-1);
          const weiger = async (weigering: Error): Promise<Uitkomst<Gevraagd>> => {
            await opslag.schrijfAudit(
              regel(
                wie,
                'correctie vragen geweigerd',
                verslag === undefined ? 'melding' : 'verslag',
                verslag ?? melding,
              ),
            );
            return { weigering };
          };
          if (persoon === undefined || verslag === undefined || laatste === undefined) {
            return weiger(new MeldingNietGevonden());
          }
          const toets = toetsCorrectietekst(invoer.tekst, 'tekst');
          if (!toets.geldig) return weiger(new OngeldigeInvoer(toets.fout));

          const { inzending } = invoer;
          const eerder = inzending === undefined ? undefined : await opslag.correctieverzoekBijInzending(inzending);
          if (eerder !== undefined) {
            const zelfdeVersie = invoer.versie === undefined || invoer.versie === eerder.versie;
            const zelfde =
              eerder.verslag === verslag && zelfdeVersie && eerder.persoon === persoon && eerder.tekst === toets.tekst;
            if (!zelfde) return weiger(new InzendingAlOntvangen());
            await opslag.schrijfAudit(regel(wie, 'correctie vragen herhaald', 'verslag', verslag));
            return { gelukt: gevraagd(melding, eerder) };
          }
          // Na de toets op een herhaling: het eerste verzoek kan zijn aangekomen vóór de nieuwe versie.
          if (isVeranderd(invoer, laatste)) return weiger(new VerslagVeranderd());

          const verzoek: NieuwCorrectieverzoek = {
            id: this.nieuwId(),
            verslag,
            versie: laatste.versie,
            persoon,
            tekst: toets.tekst,
            ingediendOp: tijdstip,
            inzending,
          };
          await opslag.voegCorrectieverzoekToe(verzoek);
          await opslag.voegCorrectietaakToe(melding, verzoek.id);
          await opslag.schrijfAudit(regel(wie, 'correctie vragen', 'verslag', verslag));
          return { gelukt: gevraagd(melding, verzoek) };
        }),
      bezet,
    );

    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}

export class CorrectieInzien {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Verslagtransacties,
  ) {}

  async inzien(inwoner: Inwoner, melding: string, id: string): Promise<CorrectieVoorDeInwoner> {
    const { persoon, wie } = await alsCliënt(this.portaal, inwoner, melding);
    const gemeente: GemeenteId = inwoner.gemeente;

    const gevonden = await this.transacties.binnen(gemeente, async (opslag) => {
      const verslag = await opslag.verslagVan(melding);
      const verzoek = verslag === undefined ? undefined : await opslag.correctieverzoek(id);
      // Een verzoek bij het verslag van een andere melding bestaat voor deze melding niet.
      const hoortErbij = verzoek !== undefined && verzoek.verslag === verslag ? verzoek : undefined;
      const toegestaan = persoon !== undefined && hoortErbij !== undefined;
      await opslag.schrijfAudit(
        regel(
          wie,
          toegestaan ? 'raadplegen' : 'raadplegen geweigerd',
          hoortErbij ? 'correctieverzoek' : 'melding',
          hoortErbij ? id : melding,
        ),
      );
      return toegestaan ? hoortErbij : undefined;
    });
    if (gevonden === undefined) throw new MeldingNietGevonden();

    return {
      id: gevonden.id,
      melding,
      versie: gevonden.versie,
      tekst: gevonden.tekst,
      ingediendOp: gevonden.ingediendOp,
      status: correctiestatus(gevonden.afhandeling),
      uitleg: gevonden.afhandeling?.uitleg ?? null,
      nieuweVersie: gevonden.afhandeling?.nieuweVersie ?? null,
    };
  }
}

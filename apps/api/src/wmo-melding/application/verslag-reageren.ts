import type { Doel } from '../../autorisatie/domain/doel.js';
import { type ReactieInvoer, toetsReactie } from '../domain/reactie.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { GegevenReactie, Verslagtransacties } from './verslagopslag.js';
import { type GelezenVersie, isVeranderd, VerslagVeranderd } from './verslag-veranderd.js';

// R-015 Reageren op het verslag (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 4, 8, 12 en
// 20; ADR-0029). Alleen de cliënt, op de laatste verstrekte versie, met doel `reageren op eigen zaak`
// (grondslag B-001 art. 2.3.2 lid 1: het onderzoek in samenspraak met de cliënt). Een tweede reactie is een
// nieuwe rij; de laatste telt. Er ontstaat geen aanvraag (briefing E).
// Weigeren: niet de cliënt of geen verstrekte versie `404`; een onbekend antwoord `422`; beide met een
// auditregel `reageren geweigerd`. Las de inwoner een versie die intussen is vervangen: `409`, met dezelfde auditregel (GC-209).

const DOEL: Doel = 'reageren op eigen zaak';

export interface Gereageerd {
  readonly melding: string;
  readonly verslag: string;
  readonly versie: number;
  readonly reactie: GegevenReactie;
}

type Uitkomst = { readonly gereageerd: Gereageerd } | { readonly weigering: Error };

export class VerslagReageren {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Verslagtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async reageren(inwoner: Inwoner, melding: string, invoer: ReactieInvoer & GelezenVersie): Promise<Gereageerd> {
    const { gemeente } = inwoner;
    const tijdstip = this.nu();
    const persoon = await this.portaal.persoonMetBsn(gemeente, inwoner.bsn);
    const rollen = persoon === undefined ? [] : await this.portaal.rollenBij(gemeente, melding, persoon);
    const isCliënt =
      inwoner.rollen.includes('inwoner') && toetsDoel(inwoner.rollen, DOEL).toegestaan && rollen.includes('cliënt');
    const wie = actorVanInwoner(inwoner, persoon);

    // ADR-0033, aanvulling 2026-11-14: bij een lock_timeout een auditregel in een nieuwe transactie.
    const bezet = auditInNieuweTransactie(this.transacties, gemeente, {
      ...wie,
      handeling: 'reageren bezet',
      objecttype: 'melding',
      objectId: melding,
      doel: DOEL,
    });
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Uitkomst> => {
          // ADR-0033: eerst de lock op de melding, dan de laatste versie.
          await opslag.vergrendelMelding(melding);
          const verslag = await opslag.verslagVan(melding);
          const laatste = verslag === undefined ? undefined : (await opslag.versies(verslag)).at(-1);
          const weiger = async (weigering: Error): Promise<Uitkomst> => {
            await opslag.schrijfAudit({
              ...wie,
              handeling: 'reageren geweigerd',
              objecttype: verslag === undefined ? 'melding' : 'verslag',
              objectId: verslag ?? melding,
              doel: DOEL,
            });
            return { weigering };
          };
          if (!isCliënt || persoon === undefined || verslag === undefined || laatste === undefined) {
            return weiger(new MeldingNietGevonden());
          }
          const toets = toetsReactie(invoer);
          if (!toets.geldig) return weiger(new OngeldigeInvoer(toets.fout));
          if (isVeranderd(invoer, laatste)) return weiger(new VerslagVeranderd());

          const reactie: GegevenReactie = { ...toets.reactie, tijdstip };
          await opslag.voegReactieToe(verslag, laatste.versie, persoon, reactie);
          await opslag.schrijfAudit({
            ...wie,
            handeling: 'reageren',
            objecttype: 'verslag',
            objectId: verslag,
            doel: DOEL,
          });
          return { gereageerd: { melding, verslag, versie: laatste.versie, reactie } };
        }),
      bezet,
    );

    if ('gereageerd' in uitkomst) return uitkomst.gereageerd;
    throw uitkomst.weigering;
  }
}

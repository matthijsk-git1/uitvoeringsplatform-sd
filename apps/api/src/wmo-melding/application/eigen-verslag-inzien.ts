import { type Correctiestatus, correctiestatus } from '../domain/correctie.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { type Letter, ONDERWERPEN, type Stand, standVan } from '../domain/verslag.js';
import { actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { AuditSchrijver } from './poorten.js';
import type { GegevenReactie, PortaalVerslagLezer } from './verslagopslag.js';

// R-014 Het verslag in het portaal (besluiten-briefing-d.md punt 13; ADR-0028). Alleen de cliënt ziet
// het, en alleen de laatste verstrekte versie, met de zeven onderwerpen en de dag van verstrekken
// (GC-065). Doel `eigen zaak volgen` (B-001 art. 5.3.2). Wie de melding namens een ander deed, krijgt
// 404 met een auditregel `raadplegen geweigerd` op het verslag (GC-066, ADR-0024 P3). Een concept is
// nooit zichtbaar: zonder verstrekte versie ook 404, met een auditregel. De correctieverzoeken staan erbij
// zonder tekst en uitleg; die ziet de cliënt per verzoek, met een eigen auditregel (R-017, GC-061).

const DOEL: Doel = 'eigen zaak volgen';

export interface OnderwerpVoorDeInwoner {
  readonly letter: Letter;
  readonly wettekst: string;
  readonly stand: Stand;
  readonly inhoud: string | null;
  readonly nietVanToepassingReden: string | null;
  readonly herkomst: string | null;
}

export interface EigenVerslag {
  readonly melding: string;
  readonly verslag: string;
  readonly versie: number;
  /** ISO-tijdstip waarop het verslag in het portaal toegankelijk werd. */
  readonly verstrektOp: string;
  readonly onderwerpen: readonly OnderwerpVoorDeInwoner[];
  /** De laatste reactie van de cliënt op deze versie, of null (R-015). */
  readonly reactie: GegevenReactie | null;
  /** Alle correctieverzoeken bij het verslag, ook bij eerdere versies (R-017). */
  readonly correctieverzoeken: readonly CorrectieInHetVerslag[];
}

export interface CorrectieInHetVerslag {
  readonly id: string;
  readonly versie: number;
  readonly ingediendOp: string;
  readonly status: Correctiestatus;
  readonly nieuweVersie: number | null;
}

export class EigenVerslagInzien {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly verslagen: PortaalVerslagLezer,
    private readonly audit: AuditSchrijver,
  ) {}

  async inzien(inwoner: Inwoner, melding: string): Promise<EigenVerslag> {
    const { gemeente } = inwoner;
    const persoon = await this.portaal.persoonMetBsn(gemeente, inwoner.bsn);
    const rollen = persoon === undefined ? [] : await this.portaal.rollenBij(gemeente, melding, persoon);
    const isCliënt =
      inwoner.rollen.includes('inwoner') && toetsDoel(inwoner.rollen, DOEL).toegestaan && rollen.includes('cliënt');
    const gevonden = await this.verslagen.laatsteVersie(gemeente, melding);
    const versie = isCliënt ? gevonden?.versie : undefined;

    await this.audit.schrijf(gemeente, {
      // Zonder persoon in de gemeente de inlog, met actortype `inlog`, zoals bij "mijn zaak" (R-007; ADR-0025,
      // aanvulling 2026-11-12).
      ...actorVanInwoner(inwoner, persoon),
      handeling: versie ? 'raadplegen' : 'raadplegen geweigerd',
      objecttype: gevonden ? 'verslag' : 'melding',
      objectId: gevonden?.verslag ?? melding,
      doel: DOEL,
    });
    if (!gevonden || !versie) throw new MeldingNietGevonden();

    const per = new Map(versie.onderwerpen.map((o) => [o.letter, o]));
    const reactie = (await this.verslagen.laatsteReactieOp(gemeente, gevonden.verslag, versie.versie)) ?? null;
    const correctieverzoeken = (await this.verslagen.correctieverzoekenVan(gemeente, gevonden.verslag)).map((v) => ({
      id: v.id,
      versie: v.versie,
      ingediendOp: v.ingediendOp,
      status: correctiestatus(v.afhandeling),
      nieuweVersie: v.afhandeling?.nieuweVersie ?? null,
    }));
    return {
      reactie,
      correctieverzoeken,
      melding,
      verslag: gevonden.verslag,
      versie: versie.versie,
      verstrektOp: versie.verstrektOp,
      onderwerpen: ONDERWERPEN.map(({ letter, wettekst }) => {
        const o = per.get(letter);
        const inhoud = o?.inhoud ?? null;
        const nietVanToepassingReden = o?.nietVanToepassingReden ?? null;
        return {
          letter,
          wettekst,
          stand: standVan({ inhoud, nietVanToepassingReden }),
          inhoud,
          nietVanToepassingReden,
          herkomst: o?.herkomst ?? null,
        };
      }),
    };
  }
}

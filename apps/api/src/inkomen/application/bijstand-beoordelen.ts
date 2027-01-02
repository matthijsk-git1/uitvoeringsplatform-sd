import type { AuditRegel } from '../../audit/audittrail.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Beoordeling, beoordelingsfout } from '../domain/beoordeling.js';
import type { Centen } from '../domain/centen.js';
import { feitfout, type Feitwaarde } from '../domain/inkomensfeit.js';
import { kostenOntstaanOp, type Raadsbesluit, raadsbesluitfout } from '../domain/raadsbesluit.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { type BeoordelingVoorDeConsulent, grensUit, hoogste, leesBeoordeling } from './beoordeling-lezen.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  leesBijEigenAanvraag,
  werkOnderLock,
  type Werkuitkomst,
} from './eigen-aanvraag.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet, type Invoerreden } from './inkomensfouten.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { EerdereMelding, Inkomenswerkopslag, Inkomenswerktransacties, Vastgelegd } from './inkomenswerkopslag.js';
import { bijstandszaakkopVan, type MetBijstandszaakkop } from './zaakkop.js';

// R-060, R-063 en R-064 Beoordelen (docs/context/inkomen/regels.md): de consulent van de aanvraag beantwoordt de vragen in hun volgorde, neemt over wat in
// het besluit van de Raad staat, en legt feiten vast met de dag waarop ze gelden en de dag waarop de gemeente ze hoorde (ADR-0047). Alles komt erbij:
// een eerdere versie of een eerder feit blijft staan. Bedragen, het kenmerk en de toelichting staan nooit in de audit (R-072).

export const FEIT = 'inkomensfeit';
const MELDING = 'inkomensmelding';
export const BEOORDELING = 'inkomensbeoordeling';

/** [P] Een grens tegen misbruik. */
const MAX_REDEN = 500;

export interface Vastlegverzoek {
  /** Het hoogste volgnummer dat het scherm toonde: staat er intussen meer, dan is er niets opgeslagen. */
  readonly gezien: number;
  /** De dag waarop de gemeente het hoorde; het scherm stelt vandaag voor (ADR-0047). */
  readonly bekendOp: Kalenderdatum;
  /** Bij een correctie het volgnummer van het feit dat niet klopte. */
  readonly vervangt: number | null;
}

export interface NieuwFeit extends Vastlegverzoek {
  /** De eigen bijdrage loopt via `legRaadsbesluitVast`: die komt altijd uit een besluit. */
  readonly waarde: Extract<Feitwaarde, { readonly soort: 'inkomen' | 'vermogen' | 'leefvorm' | 'toestemming partner' }>;
  readonly geldtVanaf: Kalenderdatum;
}

export interface NieuwRaadsbesluit extends Vastlegverzoek {
  readonly besluit: Raadsbesluit;
  readonly eigenBijdrage: Centen;
}

/** Neemt de lock, en geeft de aanvraag als ze van deze consulent is en hij haar oppakte. */
export async function vergrendelOpgepakte(
  opslag: Inkomenswerkopslag,
  consulent: Inkomensmedewerker,
  id: string,
): Promise<Werkuitkomst<EigenAanvraag>> {
  await opslag.vergrendelAanvraag(id);
  const aanvraag = await eigenAanvraag(opslag, consulent, id);
  if (aanvraag === undefined) return { weigering: new InkomensaanvraagNietGevonden() };
  if (!aanvraag.toewijzing.opgepakt) return { weigering: new InkomensstandPastNiet('nog niet opgepakt') };
  // Wat er na een toekenning nog bij kan: `bijstand-vervolgen.ts` (R-070).
  if ((await opslag.feitBijBesluit(id)) !== undefined)
    return { weigering: new InkomensstandPastNiet('besluit vastgesteld') };
  return { klaar: aanvraag };
}

/** Legt een feit vast onder de lock van de aanvraag. Geeft het object voor de auditregel, of waarom het niet kan. */
export async function voegFeitToe(
  opslag: Inkomenswerkopslag,
  { aanvraag, actor, tijdstip }: Vastgelegd,
  { gezien, bekendOp, vervangt }: Vastlegverzoek,
  waarde: Feitwaarde & { readonly geldtVanaf: Kalenderdatum },
): Promise<string | InkomensinvoerGeweigerd | InkomensstandPastNiet> {
  const feiten = await opslag.feiten(aanvraag);
  if (hoogste(feiten) !== gezien) return new InkomensstandPastNiet('feiten veranderd');
  const feit = { ...waarde, volgnummer: gezien + 1, bekendOp, vervangt };
  const fout = feitfout(feiten, feit, dagInNederland(tijdstip));
  if (fout !== null) return new InkomensinvoerGeweigerd(fout);
  await opslag.voegFeitToe({ aanvraag, herkomst: 'medewerker', door: actor, op: tijdstip }, feit);
  return `${aanvraag}/${feit.volgnummer}`;
}

/** De eigen bijdrage met wat er verder in het besluit van de Raad staat. */
export async function voegRaadsbesluitToe(
  opslag: Inkomenswerkopslag,
  vastgelegd: Vastgelegd,
  nieuw: NieuwRaadsbesluit,
  geldtVanaf: Kalenderdatum,
): Promise<string | InkomensinvoerGeweigerd | InkomensstandPastNiet> {
  const fout = raadsbesluitfout(nieuw.besluit, dagInNederland(vastgelegd.tijdstip));
  if (fout !== null) return new InkomensinvoerGeweigerd(fout);
  const waarde = { soort: 'eigen bijdrage', bedrag: nieuw.eigenBijdrage, geldtVanaf } as const;
  const gedaan = await voegFeitToe(opslag, vastgelegd, nieuw, waarde);
  if (gedaan instanceof Error) return gedaan;
  await opslag.voegRaadsbesluitToe(vastgelegd.aanvraag, nieuw.gezien + 1, nieuw.besluit);
  return gedaan;
}

/** De beoordeling met de kop van de zaak: een nieuwe leefvorm verandert ook of de aanvraag in de route past. */
export type BeoordelingMetKop = BeoordelingVoorDeConsulent & MetBijstandszaakkop;

export class BijstandBeoordelen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  inzien(consulent: Inkomensmedewerker, id: string): Promise<BeoordelingMetKop> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const gelezen = await this.#toon(opslag, consulent, aanvraag);
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN, BEOORDELING));
      return gelezen;
    });
  }

  /** Een nieuwe versie; onvolledig mag. `gezien` is de versie die de consulent zag, 0 als er nog geen was. */
  slaOp(
    consulent: Inkomensmedewerker,
    id: string,
    gezien: number,
    antwoorden: Beoordeling,
  ): Promise<BeoordelingMetKop> {
    return this.#werk(consulent, id, 'opslaan', BEOORDELING, async (opslag, aanvraag) => {
      const nu = await leesBeoordeling(opslag, aanvraag, this.#vandaag());
      if (nu.buitenDeRoute.length > 0) return new InkomensstandPastNiet('buiten de route');
      const fout = beoordelingsfout(antwoorden);
      if (fout !== null) return new InkomensinvoerGeweigerd(fout);
      if (nu.versie !== gezien) return new InkomensstandPastNiet('beoordeling veranderd');
      await opslag.voegBeoordelingToe(this.#vastgelegd(consulent, id), nu.versie + 1, antwoorden);
      return id;
    });
  }

  legFeitVast(consulent: Inkomensmedewerker, id: string, feit: NieuwFeit): Promise<BeoordelingMetKop> {
    return this.#werk(consulent, id, 'vastleggen', FEIT, async (opslag, aanvraag) => {
      if (feit.waarde.soort === 'vermogen') {
        const fout = vermogensfout(feit.waarde, await vermogensgrens(opslag, aanvraag));
        if (fout !== null) return new InkomensinvoerGeweigerd(fout);
      }
      // De partner antwoordde op papier (R-098); in het portaal antwoordt die zelf.
      if (feit.waarde.soort === 'toestemming partner' && aanvraag.partner === null) {
        return new InkomensinvoerGeweigerd('geen partner bij de aanvraag');
      }
      return voegFeitToe(opslag, this.#vastgelegd(consulent, id), feit, {
        ...feit.waarde,
        geldtVanaf: feit.geldtVanaf,
      });
    });
  }

  /** De eigen bijdrage met wat er verder in het besluit van de Raad staat (R-060). Ze geldt vanaf de dag waarop de kosten ontstonden. */
  legRaadsbesluitVast(consulent: Inkomensmedewerker, id: string, nieuw: NieuwRaadsbesluit): Promise<BeoordelingMetKop> {
    return this.#werk(consulent, id, 'vastleggen', FEIT, async (opslag) => {
      const vanaf = kostenOntstaanOp(nieuw.besluit);
      return voegRaadsbesluitToe(opslag, this.#vastgelegd(consulent, id), nieuw, vanaf);
    });
  }

  /** De inwoner meldde zich al vóór de aanvraag (R-060, V-I24). Een andere dag of reden is een nieuwe rij; dezelfde verandert niets. */
  legMeldingVast(consulent: Inkomensmedewerker, id: string, melding: EerdereMelding): Promise<BeoordelingMetKop> {
    return this.#werk(consulent, id, 'vastleggen', MELDING, async (opslag, aanvraag) => {
      if (melding.gemeldOp >= aanvraag.datumVanOntvangst) {
        return new InkomensinvoerGeweigerd('melding niet vóór de aanvraag');
      }
      const reden = melding.reden.trim();
      if (reden === '') return new InkomensinvoerGeweigerd('geen reden');
      if (reden.length > MAX_REDEN) return new InkomensinvoerGeweigerd('reden te lang');
      const nu = await opslag.melding(id);
      if (nu?.gemeldOp === melding.gemeldOp && nu.reden === reden) return null;
      await opslag.voegMeldingToe(this.#vastgelegd(consulent, id), (nu?.volgnummer ?? 0) + 1, { ...melding, reden });
      return id;
    });
  }

  /**
   * Onder de lock, bij een aanvraag die van deze consulent is en die hij oppakte. Het werk geeft het object voor de auditregel, null als er niets
   * veranderde, of waarom het niet mag. Het antwoord is de beoordeling zoals ze daarna is.
   */
  #werk(
    consulent: Inkomensmedewerker,
    id: string,
    handeling: string,
    objecttype: `inkomen${string}`,
    werk: (opslag: Inkomenswerkopslag, aanvraag: EigenAanvraag) => Promise<string | null | Error>,
  ): Promise<BeoordelingMetKop> {
    const regel = (wat: string, object = id): AuditRegel =>
      auditregelVanMedewerker(consulent, wat, object, BEOORDELEN, objecttype);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      handeling,
      (opslag) => vergrendelOpgepakte(opslag, consulent, id),
      async (opslag, aanvraag) => {
        const object = await werk(opslag, aanvraag);
        if (object instanceof Error) return { weigering: object };
        if (object !== null) await opslag.schrijfAudit(regel(handeling, object));
        return { klaar: await this.#toon(opslag, consulent, aanvraag) };
      },
    );
  }

  async #toon(
    opslag: Inkomenswerkopslag,
    { gemeente }: Inkomensmedewerker,
    aanvraag: EigenAanvraag,
  ): Promise<BeoordelingMetKop> {
    const vandaag = this.#vandaag();
    return {
      ...(await leesBeoordeling(opslag, aanvraag, vandaag)),
      zaakkop: await bijstandszaakkopVan(opslag, gemeente, aanvraag, vandaag),
    };
  }

  #vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }

  #vastgelegd(consulent: Inkomensmedewerker, aanvraag: string) {
    return { aanvraag, actor: consulent.id, tijdstip: this.nu() };
  }
}

const vermogensgrens = async (opslag: Inkomenswerkopslag, aanvraag: EigenAanvraag): Promise<Centen | null> =>
  grensUit(await opslag.parameters(), aanvraag);

/** Zoals in het portaal: alleen een bedrag boven de grens, en de grens is die van nu (R-060; B-020 art. 5 lid 1 onder c). */
function vermogensfout(
  vermogen: Extract<Feitwaarde, { readonly soort: 'vermogen' }>,
  grens: Centen | null,
): Invoerreden | null {
  if (grens === null) return 'geen vermogensgrens bekend';
  if (vermogen.getoondeGrens !== grens) return 'grens gewijzigd';
  return vermogen.bedrag !== null && vermogen.bedrag <= grens ? 'vermogen niet boven de grens' : null;
}

import type { AuditRegel } from '../../audit/audittrail.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { nietBehandelenOp } from '../../afwijzen/domain/aanvulling.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { Onderwerp } from '../../wmo-melding/domain/verslag.js';
import type { Bekendmakingskanaal } from '../domain/beschikking.js';
import {
  isEigenZaak,
  type Stand,
  type Toetsuitkomst,
  type VasteBlokken,
  zagLaatsteVerslag,
} from '../domain/conceptbeschikking.js';
import { standVanAangeboden } from './aangeboden.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type { AangebodenAanvraag, Beschikkingopslag, Beschikkingtransacties } from './beschikkingopslag.js';
import {
  AANBOD_VELDEN,
  AANVULLING_VELDEN,
  type AanvullingInBeschikking,
  aanvullingOmTeTonen,
  type AanbodInBeschikking,
  aanbodOmTeTonen,
  type AanvraagInBeschikking,
  aanvraagInBeschikking,
  BeschikkingGeweigerd,
  beslistermijnOmTeTonen,
  blokkenVoor,
  type ConceptInBeschikking,
  conceptInBeschikking,
  type Dossier,
  GeenRol,
  type GezieneVersies,
  kanaalVan,
  leesDossier,
  nietMeerTeWijzigen,
  REACTIEVERZOEK_VELDEN,
  type ReactieverzoekInBeschikking,
  reactieverzoekenOmTeTonen,
  StandVeranderd,
} from './dossier.js';

// R-029 Toetsen en de lijst Besluiten (docs/context/wmo-aanvraag/regels.md; besluiten-briefing-e.md punt 5; PL6;
// ADR-0037, optie 3A). De toetser (doel `besluit toetsen`) en de besluitvormer (doel `besluit nemen`) werken op rol
// en doel, zonder toewijzing. Ze zien de aanvraag, de laatst verstrekte versie van het verslag en de
// conceptbeschikking; niet de documenten en niet de werkaantekeningen (B-020 art. 5 lid 1 onder c). De lijst toont
// wat wacht op toetsen of op vaststellen, met vaste velden zonder inhoud. Elke raadpleging en elke weigering, ook op
// de rol, schrijft een auditregel. Het object in de audit is de beschikking, met het ID van de aanvraag.
// Vaststellen en bekendmaken staat in `vaststellen.ts` (R-030).

const TOETSEN: Doel = 'besluit toetsen';
const NEMEN: Doel = 'besluit nemen';

const isToetser = (m: Medewerker) => m.rollen.includes('toetser') && toetsDoel(m.rollen, TOETSEN).toegestaan;
export const isBesluitvormer = (m: Medewerker) =>
  m.rollen.includes('besluitvormer') && toetsDoel(m.rollen, NEMEN).toegestaan;

/** Met welk doel deze medewerker een beschikking in deze stand mag zien, of undefined. */
function doelBij(medewerker: Medewerker, stand: Stand | null): Doel | undefined {
  if (stand === 'wacht op toets' && isToetser(medewerker)) return TOETSEN;
  if (stand === 'wacht op vaststellen' && isBesluitvormer(medewerker)) return NEMEN;
  return undefined;
}

/** Een regel in de lijst Besluiten: vaste velden zonder inhoud (PL6; dreigingsmodel `besluit.md` BS-I2). */
export interface BesluitInDeLijst {
  /** Het ID van de aanvraag; daarmee opent de toetser of besluitvormer de beschikking. */
  readonly aanvraag: string;
  readonly melding: string;
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  readonly voorziening: string;
  /**
   * Het einde van de beslistermijn (R-026), of null als het niet te bepalen is (ADR-0015, aanvulling 2026-12-22) of de termijn stilstaat (R-090). Bij
   * niet behandelen de laatste dag waarop dat nog kan, als die eerder is.
   */
  readonly uitersteDatum: string | null;
  readonly stand: 'wacht op toets' | 'wacht op vaststellen';
}

export const BESLUIT_IN_DE_LIJST_VELDEN = [
  'aanvraag',
  'melding',
  'zaaknummer',
  'voorziening',
  'uitersteDatum',
  'stand',
] as const satisfies readonly (keyof BesluitInDeLijst)[];

/** Wat de toetser en de besluitvormer zien (R-029, GC-150). Zonder namen of ID's van medewerkers. */
export interface Besluit {
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  readonly aanvraag: AanvraagInBeschikking;
  readonly stand: Stand;
  readonly vast: VasteBlokken;
  readonly concept: ConceptInBeschikking;
  /** Wie de hulp gaat leveren, met welk product (R-028): daar gaat de toewijzing na het bekendmaken heen. Null bij een afwijzing (R-088) en bij niet behandelen (R-090). */
  readonly aanbod: AanbodInBeschikking | null;
  /** Bij een afwijzing: wat de cliënt is gevraagd en wat hij antwoordde (R-089). Leeg als er niets is gevraagd, en bij een toekenning. */
  readonly reactieverzoeken: readonly ReactieverzoekInBeschikking[];
  /** De vraag om aanvulling met wat er binnenkwam (R-090); null als die er niet is. */
  readonly aanvulling: AanvullingInBeschikking | null;
  /** De laatst verstrekte versie van het verslag, of null als er geen is. */
  readonly verslag: {
    readonly versie: number;
    readonly verstrektOp: string;
    readonly onderwerpen: readonly Onderwerp[];
  } | null;
  /**
   * Hoeveel correctieverzoeken van de cliënt bij het verslag nog openstaan (R-017), zonder de tekst. Ze houden het
   * toetsen en vaststellen niet tegen: de toetser en de besluitvormer wegen het zelf (R-029, R-030).
   */
  readonly openCorrectieverzoeken: number;
  /** Voor de besluitvormer: hoe de beschikking de cliënt bereikt als hij nu vaststelt (R-030). Null voor de toetser. */
  readonly kanaal: Bekendmakingskanaal | null;
}

export const BESLUIT_VELDEN = {
  besluit: [
    'zaaknummer',
    'aanvraag',
    'stand',
    'vast',
    'concept',
    'aanbod',
    'reactieverzoeken',
    'aanvulling',
    'verslag',
    'openCorrectieverzoeken',
    'kanaal',
  ],
  verslag: ['versie', 'verstrektOp', 'onderwerpen'],
  aanbod: AANBOD_VELDEN,
  reactieverzoek: REACTIEVERZOEK_VELDEN.verzoek,
  aanvulling: AANVULLING_VELDEN.aanvulling,
  onderwerp: ['letter', 'inhoud', 'nietVanToepassingReden', 'herkomst'],
} as const;

function uitersteDagVan(a: AangebodenAanvraag, vandaag: Kalenderdatum): Kalenderdatum | null {
  const { einddatum } = beslistermijnOmTeTonen(a, vandaag);
  const totEnMet =
    a.besluit === 'niet behandelen' ? (nietBehandelenOp(a.aanvulling, vandaag)?.bekendTotEnMet ?? null) : null;
  if (einddatum === null || totEnMet === null) return einddatum ?? totEnMet;
  return totEnMet < einddatum ? totEnMet : einddatum;
}

type Uitkomst = { readonly gelukt: Besluit } | { readonly weigering: Error };

export class Besluiten {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /**
   * Wat wacht op toetsen (voor de toetser) of op vaststellen (voor de besluitvormer), op de uiterste datum. Zonder
   * een van beide rollen `GeenRol`, zonder auditregel (zoals de teamwerkvoorraad, T6). Een auditregel per getoonde
   * zaak, met het doel van de rol waarmee ze getoond wordt.
   */
  async lijst(medewerker: Medewerker): Promise<{ readonly besluiten: readonly BesluitInDeLijst[] }> {
    if (!isToetser(medewerker) && !isBesluitvormer(medewerker)) throw new GeenRol();
    return this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      const instelling = await opslag.instelling();
      if (instelling === undefined) return { besluiten: [] };
      const vandaag = dagInNederland(this.nu());
      const regels: (BesluitInDeLijst & { readonly doel: Doel })[] = [];
      const aangeboden = await opslag.aangebodenAanvragen();
      const verslagversies = await opslag.laatsteVerslagversies(aangeboden.map((a) => a.melding));
      const zaaknummers = await opslag.zaaknummers(aangeboden.map((a) => a.melding));
      for (const a of aangeboden) {
        const stand = standVanAangeboden(a, instelling, verslagversies.get(a.melding), vandaag);
        const doel = doelBij(medewerker, stand);
        if (doel === undefined || (stand !== 'wacht op toets' && stand !== 'wacht op vaststellen')) continue;
        regels.push({
          aanvraag: a.aanvraag,
          melding: a.melding,
          zaaknummer: zaaknummers.get(a.melding) ?? '',
          voorziening: a.voorziening,
          uitersteDatum: uitersteDagVan(a, vandaag),
          stand,
          doel,
        });
      }
      // Zonder uiterste datum onderaan, zoals in de werkvoorraad (ADR-0015).
      const ONDERAAN = '9999-12-31';
      regels.sort(
        (a, b) =>
          (a.uitersteDatum ?? ONDERAAN).localeCompare(b.uitersteDatum ?? ONDERAAN, 'en') ||
          a.aanvraag.localeCompare(b.aanvraag, 'en'),
      );
      for (const r of regels) await opslag.schrijfAudit(this.#regel(medewerker, r.doel)('raadplegen', r.aanvraag));
      return {
        besluiten: regels.map(({ aanvraag, melding, zaaknummer, voorziening, uitersteDatum, stand }) => ({
          aanvraag,
          melding,
          zaaknummer,
          voorziening,
          uitersteDatum,
          stand,
        })),
      };
    });
  }

  /**
   * Eén beschikking die wacht op toetsen of vaststellen. Past de rol niet bij de stand, of bestaat de aanvraag niet:
   * 404 met een auditregel; zonder een van beide rollen 403 met een auditregel (ADR-0037, optie 3A).
   */
  async inzien(medewerker: Medewerker, aanvraagId: string): Promise<Besluit> {
    const beideNiet = !isToetser(medewerker) && !isBesluitvormer(medewerker);
    // Het doel van de poging: dat van de rol die de medewerker heeft; zonder rol dat van de toets.
    const doelVanPoging = isToetser(medewerker) || beideNiet ? TOETSEN : NEMEN;
    const uitkomst = await this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst> => {
      const weiger = async (fout: Error): Promise<Uitkomst> => {
        await opslag.schrijfAudit(this.#regel(medewerker, doelVanPoging)('raadplegen geweigerd', aanvraagId));
        return { weigering: fout };
      };
      if (beideNiet) return weiger(new GeenRol());
      const aanvraag = await opslag.aanvraag(aanvraagId);
      const dossier = aanvraag && (await leesDossier(opslag, aanvraag, dagInNederland(this.nu())));
      const doel = dossier && doelBij(medewerker, dossier.stand);
      if (dossier === undefined || doel === undefined) return weiger(new MeldingNietGevonden());
      await opslag.schrijfAudit(this.#regel(medewerker, doel)('raadplegen', aanvraagId));
      return { gelukt: await this.#beeld(medewerker, opslag, dossier) };
    });
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }

  /** Goedkeuren (handeling `toetsen`): daarna wacht de conceptbeschikking op vaststellen. */
  async keurGoed(medewerker: Medewerker, aanvraagId: string, invoer: GezieneVersies): Promise<Besluit> {
    return this.#toets(medewerker, aanvraagId, 'toetsen', invoer, 'goedgekeurd', null);
  }

  /** Terugsturen, met een reden die niet leeg mag zijn (GC-149). De beslistermijn loopt door (GC-148). */
  async stuurTerug(
    medewerker: Medewerker,
    aanvraagId: string,
    invoer: GezieneVersies & { readonly reden?: string | undefined },
  ): Promise<Besluit> {
    return this.#toets(medewerker, aanvraagId, 'terugsturen', invoer, 'teruggestuurd', invoer.reden ?? '');
  }

  /**
   * De volgorde (R-029): de rol (403); de aanvraag bestaat (404); de gemeente toetst (422 `geen toets in deze
   * gemeente`); de stand is `wacht op toets`, en de versies van het concept en het verslag zijn die de toetser zag
   * (409); niet de eigen zaak (422 `eigen zaak`); bij terugsturen een reden (422). Elke weigering met `<handeling>
   * geweigerd`.
   */
  async #toets(
    medewerker: Medewerker,
    aanvraagId: string,
    handeling: 'toetsen' | 'terugsturen',
    gezien: GezieneVersies,
    uitkomst: Toetsuitkomst,
    reden: string | null,
  ): Promise<Besluit> {
    const tijdstip = this.nu();
    const vandaag = dagInNederland(tijdstip);
    const regel = this.#regel(medewerker, TOETSEN);
    const { gemeente } = medewerker;
    if (!isToetser(medewerker)) {
      await this.transacties.binnen(gemeente, (opslag) =>
        opslag.schrijfAudit(regel(`${handeling} geweigerd`, aanvraagId)),
      );
      throw new GeenRol();
    }
    // De lock staat op de melding; welke dat is, zegt de aanvraag. Die verandert nooit (R-025), dus lezen vóór de
    // lock is veilig; al het andere wordt na de lock gelezen.
    const bekend: OpgeslagenAanvraag | undefined = await this.transacties.binnen(gemeente, (opslag) =>
      opslag.aanvraag(aanvraagId),
    );
    if (bekend === undefined) {
      await this.transacties.binnen(gemeente, (opslag) =>
        opslag.schrijfAudit(regel(`${handeling} geweigerd`, aanvraagId)),
      );
      throw new MeldingNietGevonden();
    }
    const resultaat = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Uitkomst> => {
          await opslag.vergrendelMelding(bekend.melding);
          const gedaan = await (async (): Promise<Uitkomst> => {
            const dossier = await leesDossier(opslag, bekend, vandaag);
            if (dossier === undefined) return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld') };
            if (dossier.instelling.toets === 'nooit') {
              return { weigering: new BeschikkingGeweigerd('geen toets in deze gemeente') };
            }
            const vast = nietMeerTeWijzigen(dossier);
            if (vast !== undefined && dossier.vaststelling === undefined) return { weigering: vast };
            // Vóór de andere standen: de toetser hoort wat er veranderde, en niet alleen "niet in deze stand".
            if (dossier.vervallenDoor !== null) return { weigering: new StandVeranderd(dossier.vervallenDoor) };
            if (dossier.stand !== 'wacht op toets' || dossier.laatste === undefined) {
              return { weigering: new StandVeranderd('niet in deze stand') };
            }
            if (gezien.versie !== dossier.laatste.volgnummer) {
              return { weigering: new StandVeranderd('concept veranderd') };
            }
            if (!zagLaatsteVerslag(gezien.verslagversie, dossier.verslag?.versie)) {
              return { weigering: new StandVeranderd('verslag veranderd') };
            }
            if (isEigenZaak(medewerker.id, dossier.voorbereiders)) {
              return { weigering: new BeschikkingGeweigerd('eigen zaak') };
            }
            const schoon = reden === null ? null : reden.trim();
            if (schoon !== null && schoon === '') return { weigering: new BeschikkingGeweigerd('reden ontbreekt') };
            if (schoon !== null && schoon.length > 2000)
              return { weigering: new BeschikkingGeweigerd('reden te lang') };
            await opslag.voegToetsToe(bekend.melding, bekend.id, {
              volgnummer: dossier.laatste.volgnummer,
              uitkomst,
              reden: schoon,
              door: medewerker.id,
              op: tijdstip,
            });
            await opslag.schrijfAudit(regel(handeling, bekend.id));
            const opnieuw = await leesDossier(opslag, bekend, vandaag);
            if (opnieuw === undefined) throw new Error('De instelling van de gemeente verdween in de transactie');
            return { gelukt: await this.#beeld(medewerker, opslag, opnieuw) };
          })();
          if ('weigering' in gedaan) await opslag.schrijfAudit(regel(`${handeling} geweigerd`, bekend.id));
          return gedaan;
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${handeling} bezet`, bekend.id)),
    );
    if ('gelukt' in resultaat) return resultaat.gelukt;
    throw resultaat.weigering;
  }

  async #beeld(medewerker: Medewerker, opslag: Beschikkingopslag, dossier: Dossier): Promise<Besluit> {
    if (dossier.laatste === undefined || dossier.stand === null) throw new Error('Een besluit zonder concept');
    const { verslag } = dossier;
    const isAfwijzing = dossier.laatste.uitkomst === 'afwijzing';
    return {
      zaaknummer: dossier.zaaknummer,
      aanvraag: aanvraagInBeschikking(dossier),
      stand: dossier.stand,
      vast: blokkenVoor(medewerker.gemeente, dossier),
      concept: conceptInBeschikking(dossier.laatste),
      aanbod: dossier.laatste.uitkomst === 'toekenning' ? await aanbodOmTeTonen(opslag, dossier) : null,
      reactieverzoeken: isAfwijzing ? reactieverzoekenOmTeTonen(dossier, dossier.vandaag) : [],
      aanvulling: aanvullingOmTeTonen(dossier),
      verslag:
        verslag === undefined
          ? null
          : {
              versie: verslag.versie,
              verstrektOp: verslag.verstrektOp,
              onderwerpen: verslag.onderwerpen.map(({ letter, inhoud, nietVanToepassingReden, herkomst }) => ({
                letter,
                inhoud,
                nietVanToepassingReden,
                herkomst,
              })),
            },
      openCorrectieverzoeken: await opslag.aantalOpenCorrectieverzoeken(dossier.aanvraag.melding),
      kanaal: doelBij(medewerker, dossier.stand) === NEMEN ? await kanaalVan(opslag, dossier) : null,
    };
  }

  #regel(medewerker: Medewerker, doel: Doel) {
    return (handeling: string, aanvraag: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype: 'beschikking',
      objectId: aanvraag,
      doel,
    });
  }
}

import type { AuditRegel } from '../../audit/audittrail.js';
import type { Bewaarcategorie } from '../../archief/domain/bewaartermijn.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Jeugdaanvulling } from '../domain/aanvulvraag.js';
import { type Jeugdbesluit, maakBekend } from '../domain/besluit.js';
import { GETOETSTE_GEMEENTEHANDELINGEN } from '../domain/taken.js';
import { Geheugentoewijzingen } from './geheugen-toewijzing.testhulp.js';
import type { Jeugddocument } from './jeugddocument.js';
import type { Jeugdbericht } from './jeugdbericht.js';
import type { Jeugdsluithandeling, VastgelegdeJeugddoorsturing } from './jeugdzaakeinde-opslag.js';
import type { Bevoegdheidsvaststelling, Jeugdaanvraag } from './jeugdopslag.js';
import { aantalRetouren } from './jeugddossier.js';
import type {
  AfgerondeAanvragen,
  AanbiederMetProduct,
  Aanbieding,
  JeugdaanvraagMetToewijzing,
  Jeugdwerkopslag,
  Jeugdzaak,
  Jeugdwerktransacties,
  NieuweBeoordeling,
  NieuweBlokkade,
  NieuweToewijzing,
  NieuweUitkomst,
  OuderEnKind,
  Retouren,
  Teamoverdracht,
  LaatsteGezag,
} from './jeugdwerkopslag.js';
import type { Verwijzing } from '../domain/verwijzing.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import type {
  NieuweBriefopening,
  NieuweGezagsvraag,
  Verwijzingstoetsrij,
  VerzoekZonderZaak,
} from './verwijzingsopslag.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

/** Een aanvraag jeugdhulp met verzonnen inhoud. */
export const jeugdaanvraag = (id: string, anders: Partial<Jeugdaanvraag> = {}): Jeugdaanvraag => ({
  id,
  zaaknummer: zaaknummerBij(id),
  team: 'jeugd',
  ontvangenOp: '2027-02-08T09:15:00.000Z',
  datumVanOntvangst: kalenderdatum('2027-02-08'),
  voorziening: 'jeugdhulp-ambulant',
  hulpvraag: 'Synthetische hulpvraag MERKWOORD',
  instemmingPortaalOp: null,
  jeugdige: 'p-kind',
  aanvrager: 'p-ouder',
  uitstel: [],
  aanvulling: null,
  ...anders,
});

const paar = ({ ouder, jeugdige }: OuderEnKind): string => `${ouder} ${jeugdige}`;

/** Een product zonder eerste of laatste dag. */
const GEEN_GRENZEN = { eersteDag: null, laatsteDag: null };

/** Het werk van Jeugd per gemeente in het geheugen: alles of niets, en schrijven zonder lock faalt (LES-0015). */
export class GeheugenJeugdwerk implements Jeugdwerktransacties {
  aanvragen: { gemeente: string; aanvraag: Jeugdaanvraag | Jeugdzaak }[] = [];
  toewijzingen: NieuweToewijzing[] = [];
  /** Voor de terugblik; de vraag zelf staat in de integratietest. */
  afgerond: AfgerondeAanvragen = { besluiten: [], antwoorden: [] };
  teamoverdrachten: Teamoverdracht[] = [];
  oppakkingen: { aanvraag: string; nummer: number }[] = [];
  uitkomsten: NieuweUitkomst[] = [];
  blokkades: NieuweBlokkade[] = [];
  beoordelingen: NieuweBeoordeling[] = [];
  documenten: Jeugddocument[] = [];
  woonplaatsen: Parameters<Jeugdwerkopslag['voegWoonplaatsToe']>[0][] = [];
  concepten: Parameters<Jeugdwerkopslag['voegBesluitconceptToe']>[0][] = [];
  artikelVerordening: string | null = null;
  reactieverzoeken: Parameters<Jeugdwerkopslag['voegReactieverzoekToe']>[0][] = [];
  reacties: Parameters<Jeugdwerkopslag['voegReactieToe']>[0][] = [];
  uitstel: Parameters<Jeugdwerkopslag['voegUitstelToe']>[0][] = [];
  aanvulverzoeken: Parameters<Jeugdwerkopslag['voegAanvulverzoekToe']>[0][] = [];
  aanvulontvangsten: Parameters<Jeugdwerkopslag['voegOntvangstToe']>[0][] = [];
  aanbiedingen: (Aanbieding & { readonly aanvraag: string; readonly actor: string })[] = [];
  terugsturingen: Parameters<Jeugdwerkopslag['voegTerugsturingToe']>[0][] = [];
  besluiten: Parameters<Jeugdwerkopslag['voegBesluitToe']>[0][] = [];
  verzendingen: Parameters<Jeugdwerkopslag['voegVerzendingToe']>[0][] = [];
  intrekkingen: Parameters<Jeugdwerkopslag['voegIntrekkingToe']>[0][] = [];
  doorsturingen: ({ readonly aanvraag: string } & VastgelegdeJeugddoorsturing)[] = [];
  sluithandelingen: ({ readonly aanvraag: string } & Jeugdsluithandeling)[] = [];
  /** Aanvragen waarvan een ander de lock heeft: `vergrendelOokAanvraag` geeft dan meteen `MeldingBezet`. */
  bezetteAanvragen = new Set<string>();
  berichten: Jeugdbericht[] = [];
  vaststellingen: Bevoegdheidsvaststelling[] = [];
  afsluitingen: Parameters<Jeugdwerkopslag['voegTaakafsluitingToe']>[0][] = [];
  aanbieders: AanbiederMetProduct[] = [
    { id: 'aanbieder-a', naam: 'Aanbieder A (synthetisch)', eersteDag: null, laatsteDag: null },
  ];
  signaalgrenzen: Awaited<ReturnType<Jeugdwerkopslag['signaalgrenzen']>> = [];
  ondertekening: Awaited<ReturnType<Jeugdwerkopslag['ondertekening']>> = {
    functie: 'teammanager',
    mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)',
  };
  /** Wat de bron het laatst zei, per ouder en kind ("p-ouder p-kind"). */
  gezag: Record<string, LaatsteGezag> = {};
  teams: { gemeente: string; id: string; naam: string; leiders: string[]; consulenten: string[] }[] = [];
  namen: Record<string, string> = {};
  personen: Record<string, PersoonInHetKort> = {};
  /** Wat de aanbieder vroeg, per zaak na een verwijzing (R-110). */
  verwijzingen: Record<string, Verwijzing> = {};
  /** De zaken waarvoor er al een toewijzing van hetzelfde product loopt. */
  looptAl = new Set<string>();
  verwijzingstoetsen: Verwijzingstoetsrij[] = [];
  gezagsvragen: NieuweGezagsvraag[] = [];
  briefopeningen: NieuweBriefopening[] = [];
  /** Zonder gemeente: van Vlietdorp. */
  verzoekenZonderZaak: (VerzoekZonderZaak & { readonly gemeente?: string })[] = [];
  /** De berichten waarover de kennisgever klaar is. */
  gemaild = new Set<string>();
  sluitingen: Parameters<Jeugdwerkopslag['voegSluitingToe']>[0][] = [];
  categorieen: Bewaarcategorie[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** De klok van de audit. */
  nu = (): string => '2027-03-01T10:00:00.000Z';
  readonly #auditOp = new WeakMap<AuditRegel, string>();
  readonly aanbieder = new Geheugentoewijzingen();
  bezet = false;

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Jeugdwerkopslag) => Promise<T>): Promise<T> {
    const kopie = {
      aanvragen: [...this.aanvragen],
      toewijzingen: [...this.toewijzingen],
      teamoverdrachten: [...this.teamoverdrachten],
      oppakkingen: [...this.oppakkingen],
      uitkomsten: [...this.uitkomsten],
      blokkades: [...this.blokkades],
      beoordelingen: [...this.beoordelingen],
      documenten: [...this.documenten],
      woonplaatsen: [...this.woonplaatsen],
      concepten: [...this.concepten],
      reactieverzoeken: [...this.reactieverzoeken],
      reacties: [...this.reacties],
      uitstel: [...this.uitstel],
      aanvulverzoeken: [...this.aanvulverzoeken],
      aanvulontvangsten: [...this.aanvulontvangsten],
      aanbiedingen: [...this.aanbiedingen],
      terugsturingen: [...this.terugsturingen],
      besluiten: [...this.besluiten],
      verzendingen: [...this.verzendingen],
      intrekkingen: [...this.intrekkingen],
      doorsturingen: [...this.doorsturingen],
      sluithandelingen: [...this.sluithandelingen],
      berichten: [...this.berichten],
      vaststellingen: [...this.vaststellingen],
      afsluitingen: [...this.afsluitingen],
      sluitingen: [...this.sluitingen],
      verwijzingstoetsen: [...this.verwijzingstoetsen],
      gezagsvragen: [...this.gezagsvragen],
      briefopeningen: [...this.briefopeningen],
      personen: { ...this.personen },
      audit: [...this.audit],
    };
    const terug = this.aanbieder.kopie();
    try {
      return await werk(this.#opslag(gemeente));
    } catch (fout) {
      Object.assign(this, kopie);
      terug();
      throw fout;
    }
  }

  schrijfAudit(gemeente: GemeenteId, regel: AuditRegel): void {
    this.#auditOp.set(regel, this.nu());
    this.audit.push({ gemeente, regel });
  }

  /** Zoals `jeugdtoewijzing`: wie de aanvraag kreeg, of niemand als ze naar een ander team ging. */
  get #geschiedenis(): { readonly aanvraag: string; readonly nummer: number; readonly consulent: string | null }[] {
    return [...this.toewijzingen, ...this.teamoverdrachten.map((o) => ({ ...o, consulent: null }))];
  }

  /** Zoals `aanvulling-opslag.ts`: de laatste vraag, met de eerste dag waarop de brief openging. */
  aanvullingVan(aanvraag: string): Jeugdaanvulling | null {
    const verzoek = this.aanvulverzoeken.filter((v) => v.aanvraag === aanvraag).at(-1);
    if (verzoek === undefined) return null;
    const geopend = this.vaststellingen.find(
      (v) =>
        v.aanvraag === aanvraag &&
        v.handeling === 'aanvulbrief openen' &&
        v.uitkomst === 'bevoegd' &&
        v.tijdstip >= verzoek.tijdstip,
    );
    return {
      verzoek,
      geopendOp: verzoek.kanaal === 'post' && geopend ? kalenderdatum(dagInNederland(geopend.tijdstip)) : null,
      ontvangen: this.aanvulontvangsten
        .filter((o) => o.aanvraag === aanvraag && o.volgnummer === verzoek.volgnummer)
        .map(({ stuk, ontvangenOp, weg, tijdstip }) => ({ stuk, ontvangenOp, weg, op: tijdstip })),
    };
  }

  #laatsteSluithandeling = (aanvraag: string) => this.sluithandelingen.filter((s) => s.aanvraag === aanvraag).at(-1);

  #opslag(gemeente: GemeenteId): Jeugdwerkopslag {
    const sloten = new Set<string>();
    const vergrendel = async (slot: string) => {
      if (this.bezet) throw new MeldingBezet();
      sloten.add(slot);
    };
    const eis = (slot: string) => {
      if (!sloten.has(slot)) throw new Error(`schrijven zonder lock op ${slot}`);
    };
    const teams = this.teams.filter((t) => t.gemeente === gemeente);
    const alles = this.aanvragen
      .filter((a) => a.gemeente === gemeente)
      .map(({ aanvraag }): JeugdaanvraagMetToewijzing => {
        const laatste = this.#geschiedenis
          .filter((t) => t.aanvraag === aanvraag.id)
          .sort((a, b) => b.nummer - a.nummer)[0];
        const sluiting = this.sluitingen.find((s) => s.aanvraag === aanvraag.id);
        const sluithandeling = this.#laatsteSluithandeling(aanvraag.id);
        const zonderBesluit = sluithandeling?.handeling === 'gesloten' ? sluithandeling : undefined;
        return {
          weg: 'portaal',
          ...aanvraag,
          uitstel: [...aanvraag.uitstel, ...this.uitstel.filter((u) => u.aanvraag === aanvraag.id)],
          aanvulling: this.aanvullingVan(aanvraag.id) ?? aanvraag.aanvulling,
          toewijzing: laatste?.consulent
            ? {
                nummer: laatste.nummer,
                consulent: laatste.consulent,
                opgepakt: this.oppakkingen.some((o) => o.aanvraag === aanvraag.id && o.nummer === laatste.nummer),
              }
            : null,
          geslotenOp: sluiting?.tijdstip ?? zonderBesluit?.op ?? null,
          geslotenZonderBesluit: zonderBesluit?.reden ?? null,
          retourenBijSluiten: sluiting?.retourenGezien ?? (zonderBesluit ? 0 : null),
        };
      });
    return {
      ...this.aanbieder.opslag((aanvraag) => eis(`aanvraag:${aanvraag}`)),
      vergrendelTeam: (team) => vergrendel(`team:${team}`),
      vergrendelAanvraag: (id) => vergrendel(`aanvraag:${id}`),
      vergrendelUitgaandBericht: (id) => vergrendel(`bericht:${id}`),
      aanvraag: async (id) => alles.find((a) => a.id === id),
      aanvragenBij: async (consulent) => alles.filter((a) => a.toewijzing?.consulent === consulent),
      aanvragenInTeams: async (ids) => alles.filter((a) => ids.includes(a.team)),
      bekendgemaakt: async (ids) =>
        new Set(
          this.besluiten
            .filter((b) => b.kanaal !== 'post' || this.verzendingen.some((v) => v.aanvraag === b.aanvraag))
            .map((b) => b.aanvraag)
            .filter((id) => ids.includes(id)),
        ),
      afgerondeAanvragen: async () => this.afgerond,
      stapmomenten: async (ids) =>
        new Map(
          alles
            .filter((a) => ids.includes(a.id))
            .map(({ id }) => {
              const van = <T extends { readonly aanvraag: string }>(rijen: readonly T[]) =>
                rijen.filter((r) => r.aanvraag === id);
              const laatste = (rijen: readonly { readonly aanvraag: string; readonly tijdstip: string }[]) =>
                van(rijen)
                  .map((r) => r.tijdstip)
                  .sort()
                  .at(-1) ?? null;
              const nummerVanLaatste = Math.max(0, ...van(this.toewijzingen).map((t) => t.nummer));
              return [
                id,
                {
                  eersteConsulent: van(this.toewijzingen)[0]?.tijdstip ?? null,
                  zonderConsulentSinds:
                    van(this.teamoverdrachten).find((o) => o.nummer > nummerVanLaatste)?.tijdstip ?? null,
                  aangeboden: laatste(this.aanbiedingen),
                  teruggestuurd: laatste(this.terugsturingen),
                  vastgesteldOp: van(this.besluiten)[0]?.besluit.dagtekening ?? null,
                  ingetrokken: van(this.intrekkingen).length > 0,
                },
              ] as const;
            }),
        ),
      misschienBijEenAnder: async (ids) => {
        const bij = this.aanbieder.opslag(() => undefined);
        const uit = new Set<string>();
        for (const id of ids) {
          const aangeboden = this.aanbiedingen.some((a) => a.aanvraag === id);
          const toewijzing = await bij.aanbiedertoewijzing(id);
          if (aangeboden && !this.besluiten.some((b) => b.aanvraag === id)) uit.add(id);
          if (toewijzing?.berichten.some((b) => b.retour === null)) uit.add(id);
        }
        return uit;
      },
      retouren: async (ids) => {
        const uit = new Map<string, Retouren>();
        for (const id of ids) {
          const aantal = aantalRetouren(await this.aanbieder.opslag(() => undefined).aanbiedertoewijzing(id));
          const keren = this.afsluitingen.filter((a) => a.aanvraag === id && a.taak === 'retourbericht na sluiten');
          if (aantal > 0) uit.set(id, { aantal, gezien: Math.max(0, ...keren.map((a) => a.retourenGezien ?? 0)) });
        }
        return uit;
      },
      openKennisgevingen: async (ids) =>
        this.berichten
          .filter((b) => !this.gemaild.has(b.id) && alles.some((a) => a.id === b.aanvraag && ids.includes(a.team)))
          .map((b) => ({
            zaak: b.aanvraag,
            zaaknummer: zaaknummerBij(b.aanvraag),
            toegankelijkOp: b.toegankelijkOp,
          })),
      teamsGeleidDoor: async (wie) =>
        teams.filter((t) => t.leiders.includes(wie)).map(({ id, naam }) => ({ id, naam })),
      consulentenVan: async (ids) =>
        teams
          .filter((t) => ids.includes(t.id))
          .flatMap((t) => t.consulenten.map((id) => ({ team: t.id, id, naam: this.namen[id] ?? null }))),
      wieIs: async (persoon) => this.personen[persoon] ?? null,
      teamsMetTeamleider: async () => teams.filter((t) => t.leiders.length > 0).map(({ id, naam }) => ({ id, naam })),
      jeugdteam: async (id) => {
        const team = teams.find((t) => t.id === id);
        return team && { id, heeftTeamleider: team.leiders.length > 0 };
      },
      volgendNummer: async (aanvraag) =>
        Math.max(0, ...this.#geschiedenis.filter((t) => t.aanvraag === aanvraag).map((t) => t.nummer)) + 1,
      naarTeam: async (o) => {
        eis(`team:${o.vanTeam}`);
        eis(`aanvraag:${o.aanvraag}`);
        this.teamoverdrachten.push(o);
        this.aanvragen = this.aanvragen.map((a) =>
          a.aanvraag.id === o.aanvraag ? { ...a, aanvraag: { ...a.aanvraag, team: o.naarTeam } } : a,
        );
      },
      voegToewijzingToe: async (t) => {
        eis(`team:${alles.find((a) => a.id === t.aanvraag)?.team ?? ''}`);
        eis(`aanvraag:${t.aanvraag}`);
        this.toewijzingen.push(t);
      },
      voegOppakkingToe: async (aanvraag, nummer) => {
        eis(`aanvraag:${aanvraag}`);
        this.oppakkingen.push({ aanvraag, nummer });
      },
      laatsteAntwoordOverGezag: async (wie) => this.gezag[paar(wie)],
      uitkomstenAndereOuder: async (aanvraag) => this.uitkomsten.filter((u) => u.aanvraag === aanvraag),
      voegUitkomstAndereOuderToe: async (u) => {
        eis(`aanvraag:${u.aanvraag}`);
        this.uitkomsten.push(u);
      },
      vergrendelBlokkade: (wie) => vergrendel(`blokkade:${paar(wie)}`),
      laatsteBlokkade: async (wie) => {
        const laatste = this.blokkades.filter((b) => paar(b) === paar(wie)).at(-1);
        return (
          laatste && {
            nummer: laatste.nummer,
            blokkade: laatste.reden === null ? null : { reden: laatste.reden, sinds: laatste.tijdstip },
          }
        );
      },
      voegBlokkadeToe: async (b) => {
        eis(`blokkade:${paar(b)}`);
        this.blokkades.push(b);
      },
      laatsteBeoordeling: async (aanvraag) => this.beoordelingen.filter((b) => b.aanvraag === aanvraag).at(-1),
      voegBeoordelingToe: async (b) => {
        eis(`aanvraag:${b.aanvraag}`);
        this.beoordelingen.push(b);
      },
      documenten: async (aanvraag) => this.documenten.filter((d) => d.aanvraag === aanvraag),
      document: async (id) => this.documenten.find((d) => d.id === id),
      voegDocumentToe: async (document) => {
        eis(`aanvraag:${document.aanvraag}`);
        this.documenten.push(document);
      },
      geefDocumentVrij: async ({ document, tijdstip }) => {
        eis(`aanvraag:${this.documenten.find((d) => d.id === document)?.aanvraag ?? ''}`);
        this.documenten = this.documenten.map((d) => (d.id === document ? { ...d, vrijgegevenOp: tijdstip } : d));
      },
      laatsteWoonplaats: async (aanvraag) => this.woonplaatsen.filter((w) => w.aanvraag === aanvraag).at(-1),
      voegWoonplaatsToe: async (rij) => {
        eis(`aanvraag:${rij.aanvraag}`);
        this.woonplaatsen.push(rij);
      },
      aanbiedersVoor: async () => this.aanbieders,
      jeugdproduct: async (_, aanbieder) => {
        const product = this.aanbieder.producten.find((p) => p.aanbieder === aanbieder);
        const { eersteDag, laatsteDag } = this.aanbieders.find((a) => a.id === aanbieder) ?? GEEN_GRENZEN;
        return product && { ...product, eersteDag, laatsteDag };
      },
      ondertekening: async () => this.ondertekening,
      artikelVerordening: async () => this.artikelVerordening,
      reactieverzoeken: async (aanvraag) =>
        this.reactieverzoeken
          .filter((v) => v.aanvraag === aanvraag)
          .map((v) => ({
            ...v,
            reactie: this.reacties.find((r) => r.aanvraag === aanvraag && r.volgnummer === v.volgnummer) ?? null,
          })),
      voegReactieverzoekToe: async (verzoek) => {
        eis(`aanvraag:${verzoek.aanvraag}`);
        this.reactieverzoeken.push(verzoek);
      },
      voegReactieToe: async (reactie) => {
        eis(`aanvraag:${reactie.aanvraag}`);
        this.reacties.push(reactie);
      },
      uitstel: async (aanvraag) => this.uitstel.filter((u) => u.aanvraag === aanvraag),
      voegUitstelToe: async (uitstel) => {
        eis(`aanvraag:${uitstel.aanvraag}`);
        this.uitstel.push(uitstel);
      },
      voegAanvulverzoekToe: async (verzoek) => {
        eis(`aanvraag:${verzoek.aanvraag}`);
        this.aanvulverzoeken.push(verzoek);
      },
      voegOntvangstToe: async (ontvangst) => {
        eis(`aanvraag:${ontvangst.aanvraag}`);
        this.aanvulontvangsten.push(ontvangst);
      },
      signaalgrenzen: async () => this.signaalgrenzen,
      besluitstukken: async (aanvraag) => {
        const concepten = this.concepten.filter((c) => c.aanvraag === aanvraag);
        const aanbiedingen = this.aanbiedingen.filter((a) => a.aanvraag === aanvraag);
        const beoordelingen = this.beoordelingen.filter((b) => b.aanvraag === aanvraag);
        const besluit = this.besluiten.find((b) => b.aanvraag === aanvraag);
        const verzending = this.verzendingen.find((v) => v.aanvraag === aanvraag);
        const intrekking = this.intrekkingen.find((i) => i.aanvraag === aanvraag);
        const aanbodVan = (versie: number) => {
          const inhoud = concepten.find((c) => c.versie === versie)?.inhoud;
          const laatsteDag = this.aanbieders.find((a) => a.id === inhoud?.aanbieder)?.laatsteDag ?? null;
          const product = this.aanbieder.producten.find((p) => p.aanbieder === inhoud?.aanbieder);
          return { ingangsdatum: inhoud?.ingangsdatum ?? null, huidigAanbod: product ?? null, laatsteDag };
        };
        const bevestigd = this.berichten.some((b) => b.aanvraag === aanvraag && b.soort === 'aanvraag ingetrokken');
        return {
          laatste: concepten.at(-1),
          voorbereiders: [...beoordelingen, ...concepten, ...aanbiedingen].map((x) => x.actor),
          aanbiedingen: aanbiedingen.map((a) => ({
            ...a,
            ...aanbodVan(a.concept),
            teruggestuurd:
              this.terugsturingen
                .filter((t) => t.aanvraag === aanvraag && t.concept === a.concept && t.beoordeling === a.beoordeling)
                .map(({ reden, tijdstip }) => ({ reden, tijdstip }))[0] ?? null,
          })),
          vastgesteld: besluit?.besluit,
          bekendmaking:
            besluit?.kanaal === 'post'
              ? verzending && maakBekend(besluit.besluit, verzending.verzondenOp)
              : (besluit?.besluit as Jeugdbesluit | undefined),
          verzondenOp: verzending?.verzondenOp,
          einde: this.doorsturingen.some((d) => d.aanvraag === aanvraag)
            ? 'doorgestuurd'
            : this.#laatsteSluithandeling(aanvraag)?.handeling === 'gesloten'
              ? 'gesloten'
              : null,
          intrekking: intrekking && {
            ingetrokkenOp: intrekking.ingetrokkenOp,
            weg: intrekking.weg,
            vastgelegdOp: intrekking.tijdstip,
            kanaal: bevestigd ? 'portaal' : 'post',
          },
        };
      },
      doorsturing: async (aanvraag) => this.doorsturingen.find((d) => d.aanvraag === aanvraag),
      voegDoorsturingToe: async (aanvraag, doorsturing) => {
        eis(`aanvraag:${aanvraag}`);
        this.doorsturingen.push({ aanvraag, ...doorsturing });
      },
      sluithandelingen: async (aanvraag) => this.sluithandelingen.filter((s) => s.aanvraag === aanvraag),
      voegSluithandelingToe: async (aanvraag, handeling) => {
        eis(`aanvraag:${aanvraag}`);
        this.sluithandelingen.push({ aanvraag, ...handeling });
      },
      aanvraagMetZaaknummer: async (zaaknummer) => alles.find((a) => a.zaaknummer === zaaknummer)?.id,
      vergrendelOokAanvraag: async (aanvraag) => {
        if (this.bezetteAanvragen.has(aanvraag)) throw new MeldingBezet();
        await vergrendel(`aanvraag:${aanvraag}`);
      },
      naamVanMedewerker: async (id) => this.namen[id] ?? null,
      aanvragenMetAanbieding: async () =>
        alles.filter(
          ({ id }) =>
            this.aanbiedingen.some((a) => a.aanvraag === id) && !this.besluiten.some((b) => b.aanvraag === id),
        ),
      voegBesluitconceptToe: async (concept) => {
        eis(`aanvraag:${concept.aanvraag}`);
        this.concepten.push(concept);
      },
      voegAanbiedingToe: async (aanbieding) => {
        eis(`aanvraag:${aanbieding.aanvraag}`);
        this.aanbiedingen.push(aanbieding);
      },
      voegTerugsturingToe: async (terugsturing) => {
        eis(`aanvraag:${terugsturing.aanvraag}`);
        this.terugsturingen.push(terugsturing);
      },
      voegBesluitToe: async (besluit) => {
        eis(`aanvraag:${besluit.aanvraag}`);
        this.besluiten.push(besluit);
      },
      voegVerzendingToe: async (verzending) => {
        eis(`aanvraag:${verzending.aanvraag}`);
        this.verzendingen.push(verzending);
      },
      voegIntrekkingToe: async (intrekking) => {
        eis(`aanvraag:${intrekking.aanvraag}`);
        this.intrekkingen.push(intrekking);
      },
      voegBerichtToe: async (bericht) => {
        eis(`aanvraag:${bericht.aanvraag}`);
        this.berichten.push(bericht);
      },
      voegVaststellingToe: async (vaststelling) => void this.vaststellingen.push(vaststelling),
      toetsenBijHandelingen: async (aanvraag) =>
        this.vaststellingen.flatMap((v) => {
          const handeling = GETOETSTE_GEMEENTEHANDELINGEN.find((h) => h === v.handeling);
          return v.aanvraag === aanvraag && handeling !== undefined ? [{ ...v, handeling }] : [];
        }),
      taakafsluitingen: async (aanvraag) => this.afsluitingen.filter((a) => a.aanvraag === aanvraag),
      voegTaakafsluitingToe: async (afsluiting) => {
        eis(`aanvraag:${afsluiting.aanvraag}`);
        if (afsluiting.ingetrokkenBericht !== null) {
          eis(`bericht:${afsluiting.ingetrokkenBericht}`);
          this.aanbieder.ingetrokken.push(afsluiting.ingetrokkenBericht);
        }
        // Zoals de index van migratie 0071: één afronding per taak. Een afsluiting van vóór die migratie heeft er geen.
        const { toewijzingstaak, afronding } = afsluiting;
        if (afronding && this.afsluitingen.some((a) => a.afronding && a.toewijzingstaak === toewijzingstaak)) {
          throw new Error('jeugdtaakafsluiting_een_per_toewijzingstaak');
        }
        this.afsluitingen.push(afsluiting);
      },
      voegSluitingToe: async (sluiting) => {
        eis(`aanvraag:${sluiting.aanvraag}`);
        this.sluitingen.push(sluiting);
      },
      heeftOpenMail: async (aanvraag) => this.berichten.some((b) => b.aanvraag === aanvraag && !this.gemaild.has(b.id)),
      bewaarcategorieen: async () => this.categorieen,
      sporen: async (aanvraag) => {
        const bij = new Set([aanvraag, ...this.documenten.filter((d) => d.aanvraag === aanvraag).map((d) => d.id)]);
        for (const t of this.aanbieder.toewijzingen.filter((x) => x.aanvraag === aanvraag)) {
          bij.add(t.id);
          for (const b of this.aanbieder.berichten.filter((x) => x.toewijzing === t.id)) bij.add(b.id);
        }
        return this.audit
          .filter((a) => bij.has(a.regel.objectId))
          .map(({ regel }) => ({
            tijdstip: this.#auditOp.get(regel) ?? '',
            handeling: regel.handeling,
            actortype: 'medewerker',
            objecttype: regel.objecttype,
            doel: regel.doel,
          }));
      },
      personen: {
        metBsn: async (bsn) =>
          Object.entries(this.aanbieder.bsn).flatMap(([id, nummer]) =>
            nummer === bsn
              ? [
                  {
                    id,
                    bsn,
                    achternaam: this.personen[id]?.achternaam ?? null,
                    geboortedatum: this.personen[id]?.geboortedatum ?? null,
                  },
                ]
              : [],
          ),
        metAchternaamEnGeboortedatum: async () => [],
        voegHerkomstToe: async () => undefined,
        voegToe: async ({ id, bsn, voornamen, achternaam, geboortedatum }) => {
          this.personen[id] = { voornamen, achternaam, geboortedatum };
          if (bsn !== null) this.aanbieder.bsn[id] = bsn;
        },
        bsnVan: async (persoon) => {
          const bsn = this.aanbieder.bsn[persoon];
          return bsn === undefined ? null : parseBsn(bsn);
        },
        voornamenVan: async (persoon) => this.personen[persoon]?.voornamen ?? null,
        wieIs: async (persoon) => this.personen[persoon] ?? null,
      },
      verwijzing: async (aanvraag) => this.verwijzingen[aanvraag],
      looptAl: async (_, aanvraag) => this.looptAl.has(aanvraag),
      laatsteVerwijzingstoets: async (aanvraag) =>
        this.verwijzingstoetsen.filter((t) => t.aanvraag === aanvraag).at(-1),
      voegVerwijzingstoetsToe: async (toets) => {
        eis(`aanvraag:${toets.aanvraag}`);
        // Zoals de vreemde sleutel van migratie 0138.
        if (!this.beoordelingen.some((b) => b.aanvraag === toets.aanvraag && b.versie === toets.versie)) {
          throw new Error('een toets zonder versie van de beoordeling');
        }
        this.verwijzingstoetsen.push(toets);
      },
      gezagsvragen: async (aanvraag) => this.gezagsvragen.filter((v) => v.aanvraag === aanvraag),
      voegGezagsvraagToe: async (vraag) => {
        eis(`aanvraag:${vraag.aanvraag}`);
        this.gezagsvragen.push(vraag);
      },
      briefopeningen: async (aanvraag) => this.briefopeningen.filter((o) => o.aanvraag === aanvraag),
      voegBriefopeningToe: async (opening) => {
        eis(`aanvraag:${opening.aanvraag}`);
        this.briefopeningen.push(opening);
      },
      verzoekenZonderZaak: async (vanaf) =>
        this.verzoekenZonderZaak.filter(
          (v) => (v.gemeente ?? 'vlietdorp') === gemeente && dagInNederland(v.ontvangenOp) >= vanaf,
        ),
      schrijfAudit: async (regel) => void this.schrijfAudit(gemeente, regel),
    };
  }
}

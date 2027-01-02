import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';
import { feitenUitHetFormulier } from '../domain/aanvraagformulier.js';
import type { Aanvulverzoek, OntvangenStuk } from '../domain/aanvulling.js';
import {
  type Betaalafhandeling,
  type Betaalopdracht,
  type Betaalpoging,
  type Betaalstop,
  type GevondenBetaling,
  isAangeboden,
  type Vergelijkuitkomst,
} from '../domain/betaling.js';
import type { Betaalverloop } from '../domain/aansluiting.js';
import { type BekendmakingVoorDeConsulent, laatsteBezwaardag, naVerbetering } from '../domain/bekendmaking.js';
import { centen } from '../domain/centen.js';
import type { Draagkrachtverbruik } from '../domain/draagkrachtperiode.js';
import { leesRekeningnummer, type Rekeningnummer } from '../domain/rekeningnummer.js';
import type { Beoordeling } from '../domain/beoordeling.js';
import type { Inkomenscategorie } from '../domain/bewaring.js';
import type { Inkomensdocumentsoort } from '../domain/document.js';
import { isVervolgkern, type Ondertekening } from '../domain/inkomensbesluit.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import { rij, VLIETDORP } from '../domain/parameters.testhulp.js';
import type { Parameterrij } from '../domain/parameters.js';
import type { Raadsbesluit } from '../domain/raadsbesluit.js';
import type {
  Naherstelhandeling,
  NieuweBetaalafhandeling,
  NieuweBetaalbeslissing,
  NieuweBetaalopdracht,
  NieuweBetaalrekening,
  NieuweBetaalvrijgave,
  NieuweInkomensrekening,
} from './betalingopslag.js';
import type { NieuwInkomensbericht } from './inkomensbericht.js';
import type { Inkomensaanvraag, Inkomensdocument } from './inkomensopslag.js';
import type {
  AfgerondeAanvragen,
  AanvraagMetToewijzing,
  Besluitconcept,
  BewaardeBerekening,
  EerdereMelding,
  Inkomensaanbieding,
  Inkomensterugsturing,
  NieuwDraagkrachtverbruik,
  NieuwInkomensbesluit,
  NieuweBekendmaking,
  NieuweVerzendverbetering,
  Inkomenswerkopslag,
  Inkomenswerktransacties,
  NieuweSluiting,
  NieuweToewijzing,
  Stukafhandeling,
  Vastgelegd,
} from './inkomenswerkopslag.js';
import type { GeslotenZaak, NieuwInkomensoordeel } from './vernietigingslijstopslag.js';

const RAAD: Inkomensdocumentsoort = 'besluit van de Raad';

/** De aanvraag van V-I1 met een ander nummer; synthetisch. */
export const bijstandsaanvraag = (id: string, anders: Partial<Inkomensaanvraag> = {}): Inkomensaanvraag => ({
  id,
  zaaknummer: zaaknummerBij(id),
  team: 'inkomen',
  ontvangenOp: '2027-02-08T09:15:00.000Z',
  datumVanOntvangst: kalenderdatum('2027-02-08'),
  persoon: 'p-nora',
  partner: null,
  buitenDeRoute: [],
  instemmingPortaalOp: null,
  weg: 'portaal',
  kantoor: null,
  ...anders,
});

const nummer = leesRekeningnummer('NL91 ABNA 0417 1643 00');
if (nummer === null) throw new Error('Het synthetische rekeningnummer klopt niet');
/** Een voorbeeldnummer uit de documentatie van IBAN; van niemand. */
export const REKENING_VAN_NORA: Rekeningnummer = nummer;

export const FEITEN_VAN_NORA: readonly VastgelegdFeit[] = feitenUitHetFormulier(
  {
    leefvorm: 'alleen',
    inkomensmaand: kalenderdatum('2027-01-01'),
    maandinkomen: centen(144_805),
    getoondeGrens: centen(826_500),
    vermogen: null,
  },
  kalenderdatum('2027-02-08'),
).map((feit) => ({ ...feit, herkomst: 'inwoner', vastgelegdOp: '2027-02-08T09:15:00.000Z' }));

/** Het werk van Inkomen per gemeente in het geheugen: alles of niets, en schrijven zonder lock faalt (LES-0015). */
export class GeheugenInkomenswerk implements Inkomenswerktransacties {
  aanvragen: { gemeente: string; aanvraag: Inkomensaanvraag }[] = [];
  toewijzingen: NieuweToewijzing[] = [];
  /** Voor de terugblik; de vraag zelf staat in de integratietest. */
  afgerond: AfgerondeAanvragen = { besluiten: [], betalingen: [] };
  oppakkingen: { aanvraag: string; nummer: number }[] = [];
  documenten: Inkomensdocument[] = [];
  /** Per aanvraag; zonder rij gelden de feiten van Nora. */
  feiten: Record<string, readonly VastgelegdFeit[]> = {};
  raadsbesluiten: { aanvraag: string; volgnummer: number; besluit: Raadsbesluit }[] = [];
  afhandelingen: (Vastgelegd & { feit: number; toelichting: string })[] = [];
  stukafhandelingen: (Vastgelegd & { stuk: string; afhandeling: Stukafhandeling })[] = [];
  sluitingen: NieuweSluiting[] = [];
  bewaarcategorieen: Inkomenscategorie[] = [];
  /** Per aanvraag wanneer een betaling voor het laatst werd geweigerd of terugkwam. */
  nietBetaaldOp: Record<string, string> = {};
  /** Op volgorde van vastleggen. */
  vernietigingsoordelen: NieuwInkomensoordeel[] = [];
  meldingen: (EerdereMelding & { aanvraag: string; volgnummer: number })[] = [];
  beoordelingen: { aanvraag: string; versie: number; beoordeling: Beoordeling; tijdstip: string; actor: string }[] = [];
  berekeningen: (BewaardeBerekening & { aanvraag: string; actor: string })[] = [];
  concepten: (Vastgelegd & Besluitconcept)[] = [];
  aanbiedingen: (Vastgelegd & Inkomensaanbieding)[] = [];
  terugsturingen: (Vastgelegd & Inkomensterugsturing)[] = [];
  besluiten: (Vastgelegd & NieuwInkomensbesluit)[] = [];
  bekendmakingen: (Vastgelegd & NieuweBekendmaking)[] = [];
  verzendverbeteringen: (Vastgelegd & NieuweVerzendverbetering)[] = [];
  draagkracht: (Vastgelegd & NieuwDraagkrachtverbruik)[] = [];
  /** Van een vernietigd dossier is alleen het verbruikte bedrag over (R-073). */
  vernietigd = new Set<string>();
  /** Per aanvraag; zonder rij geldt het nummer uit het formulier van Nora. */
  rekeningen: Record<string, Rekeningnummer> = {};
  /** Wat een medewerker daarna vastlegde. */
  inkomensrekeningen: NieuweInkomensrekening[] = [];
  /** Aanvragen op papier zonder rekeningnummer in de brief (R-097); bij elke andere aanvraag geldt dat van Nora. */
  zonderRekeningnummer: readonly string[] = [];
  betaalopdrachten: NieuweBetaalopdracht[] = [];
  /** Een nieuw rekeningnummer na het klaarzetten. */
  betaalrekeningen: Omit<NieuweBetaalrekening, 'tijdstip'>[] = [];
  vrijgaven: NieuweBetaalvrijgave[] = [];
  /** Wat het betaalproces en het financiële systeem erbij zetten, per kenmerk. */
  betaalverloop: Record<
    string,
    Pick<Betaalopdracht, 'systeemstand' | 'weigerreden'> & {
      pogingen: Omit<Betaalpoging, 'opnieuwBesloten'>[];
      uitgevoerdOp?: string | undefined;
    }
  > = {};
  /** Voor de aansluiting; wat de database hiervoor kiest, toetst `betaler.integratie.test.ts`. */
  betaalverlopen: Betaalverloop[] = [];
  betaalbeslissingen: NieuweBetaalbeslissing[] = [];
  betaalafhandelingen: NieuweBetaalafhandeling[] = [];
  /** De stops van een herstel die nog openstaan; de laatste achteraan. */
  betaalstops: Betaalstop[] = [];
  /** Per kenmerk wat het betaalproces na de laatste stop vond. */
  vergelijkingen: Record<string, Vergelijkuitkomst> = {};
  /** Wat het betaalproces in het financiële systeem vond, op volgorde van ontvangst. */
  gevonden: GevondenBetaling[] = [];
  nagegaan: (Naherstelhandeling & { readonly kenmerk: string })[] = [];
  hervattingen: Naherstelhandeling[] = [];
  /** Het laatste nummer uit de reeks; een mislukte transactie geeft het niet terug. */
  kenmerknummer = 0;
  /** Namens wie de gemeente over bijstand besluit; synthetisch. */
  signaalgrenzen: Signaalgrensrij[] = [];
  ondertekening: Ondertekening = { functie: 'teammanager Inkomen', mandaatbesluit: 'Mandaatbesluit Inkomen 2027' };
  aanvulverzoeken: { aanvraag: string; actor: string; verzoek: Aanvulverzoek }[] = [];
  ontvangsten: (OntvangenStuk & { aanvraag: string; actor: string })[] = [];
  berichten: NieuwInkomensbericht[] = [];
  /** Het beleid van Vlietdorp, met de drie maanden van R-064. */
  parameters: readonly Parameterrij[] = [...VLIETDORP, rij('aanvraagtermijn', 3)];
  teams: { gemeente: string; id: string; naam: string; leiders: string[]; consulenten: string[] }[] = [];
  namen: Record<string, string> = {};
  personen: Record<string, PersoonInHetKort> = {};
  /** De berichten waarover de kennisgever nog niet klaar is. */
  openBerichten: { aanvraag: string; toegankelijkOp: string }[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Een ander verzoek houdt een lock te lang vast. */
  bezet = false;

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Inkomenswerkopslag) => Promise<T>): Promise<T> {
    const kopie = {
      toewijzingen: [...this.toewijzingen],
      oppakkingen: [...this.oppakkingen],
      feiten: { ...this.feiten },
      raadsbesluiten: [...this.raadsbesluiten],
      meldingen: [...this.meldingen],
      afhandelingen: [...this.afhandelingen],
      stukafhandelingen: [...this.stukafhandelingen],
      documenten: [...this.documenten],
      sluitingen: [...this.sluitingen],
      vernietigingsoordelen: [...this.vernietigingsoordelen],
      beoordelingen: [...this.beoordelingen],
      berekeningen: [...this.berekeningen],
      concepten: [...this.concepten],
      aanbiedingen: [...this.aanbiedingen],
      terugsturingen: [...this.terugsturingen],
      besluiten: [...this.besluiten],
      bekendmakingen: [...this.bekendmakingen],
      verzendverbeteringen: [...this.verzendverbeteringen],
      draagkracht: [...this.draagkracht],
      aanvulverzoeken: [...this.aanvulverzoeken],
      ontvangsten: [...this.ontvangsten],
      berichten: [...this.berichten],
      inkomensrekeningen: [...this.inkomensrekeningen],
      betaalopdrachten: [...this.betaalopdrachten],
      betaalrekeningen: [...this.betaalrekeningen],
      vrijgaven: [...this.vrijgaven],
      betaalbeslissingen: [...this.betaalbeslissingen],
      betaalafhandelingen: [...this.betaalafhandelingen],
      betaalstops: [...this.betaalstops],
      nagegaan: [...this.nagegaan],
      gevonden: [...this.gevonden],
      betaalverloop: { ...this.betaalverloop },
      hervattingen: [...this.hervattingen],
      audit: [...this.audit],
    };
    try {
      return await werk(this.#opslag(gemeente));
    } catch (fout) {
      Object.assign(this, kopie);
      throw fout;
    }
  }

  #feitenVan(aanvraag: string): readonly VastgelegdFeit[] {
    return this.feiten[aanvraag] ?? FEITEN_VAN_NORA;
  }

  #ontvangen(aanvraag: string): readonly OntvangenStuk[] {
    return [
      ...this.#feitenVan(aanvraag)
        .filter((f) => f.soort === 'toestemming partner')
        .map((f) => ({
          soort: 'toestemming partner' as const,
          ontvangenOp: f.bekendOp,
          vastgelegdOp: f.vastgelegdOp,
        })),
      ...this.documenten
        .filter((d) => d.aanvraag === aanvraag)
        .map((d) => ({
          soort: d.soort,
          ontvangenOp: dagInNederland(d.toegevoegdOp),
          vastgelegdOp: d.toegevoegdOp,
        })),
      ...this.ontvangsten.filter((o) => o.aanvraag === aanvraag),
      ...this.#feitenVan(aanvraag)
        .filter((f) => f.soort === 'eigen bijdrage')
        .map((f) => ({ soort: RAAD, ontvangenOp: f.bekendOp, vastgelegdOp: f.vastgelegdOp })),
    ];
  }

  /** Met de laatste verbetering, zoals de view `geldende_inkomensbekendmaking` van migratie 0115. */
  #bekendmaking(aanvraag: string, volgnummer: number): BekendmakingVoorDeConsulent | undefined {
    const bij = (b: { aanvraag: string; volgnummer: number }) => b.aanvraag === aanvraag && b.volgnummer === volgnummer;
    const eerste = this.bekendmakingen.find(bij);
    const verbeteringen = this.verzendverbeteringen.filter(bij);
    return (
      eerste &&
      naVerbetering(
        eerste,
        verbeteringen.map((v) => ({ ...v, verbeterdOp: dagInNederland(v.tijdstip) })),
      )
    );
  }

  #isVervangen({ kenmerk }: NieuweBetaalopdracht): boolean {
    return this.betaalopdrachten.some((o) => o.vervangt === kenmerk);
  }

  /** Zoals de view `betaling_bij_besluit` van migratie 0105. */
  #bijBesluit(o: NieuweBetaalopdracht): Pick<Betaalopdracht, 'bijBesluit' | 'zonderBesluit'> {
    const bijBesluit = this.bekendmakingen.some(
      (b) => b.aanvraag === o.aanvraag && b.volgnummer === o.besluit && b.tijdstip <= o.tijdstip,
    );
    const { pogingen = [], systeemstand = null, weigerreden = null } = this.betaalverloop[o.kenmerk] ?? {};
    const isTerug =
      systeemstand === 'teruggeboekt' || (systeemstand === 'geweigerd' && weigerreden === 'rekeningnummer');
    return {
      bijBesluit,
      zonderBesluit: !bijBesluit && isAangeboden({ pogingen: pogingen as never, systeemstand }) && !isTerug,
    };
  }

  #afhandeling(kenmerk: string): Betaalafhandeling | null {
    const gedaan = this.betaalafhandelingen.find((b) => b.kenmerk === kenmerk);
    return gedaan ? { betaaldOp: gedaan.betaaldOp, toelichting: gedaan.toelichting, tijdstip: gedaan.tijdstip } : null;
  }

  #betaalopdracht(o: NieuweBetaalopdracht): Betaalopdracht {
    const nieuwer = this.betaalrekeningen.filter((r) => r.kenmerk === o.kenmerk);
    const rekening = nieuwer.at(-1) ?? { volgnummer: 1, rekeningnummer: o.rekeningnummer };
    const bij = (b: { aanvraag: string; volgnummer: number }) =>
      b.aanvraag === o.aanvraag && b.volgnummer === o.besluit;
    const wie = [
      ...[...this.beoordelingen, ...this.berekeningen, ...this.inkomensrekeningen].filter(
        (v) => v.aanvraag === o.aanvraag,
      ),
      ...this.betaalopdrachten.filter((v) => v.aanvraag === o.aanvraag && v.vervangt !== null),
      ...[...this.concepten, ...this.aanbiedingen, ...this.besluiten].filter(bij),
      ...nieuwer,
    ];
    return {
      kenmerk: o.kenmerk,
      aanvraag: o.aanvraag,
      besluit: o.besluit,
      bedrag: o.bedrag,
      naam: o.naam,
      rekening: { volgnummer: rekening.volgnummer, rekeningnummer: rekening.rekeningnummer },
      vrijgegeven: this.vrijgaven.some((v) => v.kenmerk === o.kenmerk && v.rekening === rekening.volgnummer),
      pogingen: (this.betaalverloop[o.kenmerk]?.pogingen ?? []).map((p) => ({
        ...p,
        opnieuwBesloten: this.betaalbeslissingen.some((b) => b.kenmerk === o.kenmerk && b.poging === p.nummer),
      })),
      systeemstand: this.betaalverloop[o.kenmerk]?.systeemstand ?? null,
      weigerreden: this.betaalverloop[o.kenmerk]?.weigerreden ?? null,
      afhandeling: this.#afhandeling(o.kenmerk),
      ...this.#bijBesluit(o),
      eerderBetaald: this.betaalopdrachten.some(
        (e) =>
          e.kenmerk !== o.kenmerk &&
          this.#bijBesluit(e).zonderBesluit &&
          [e, ...this.betaalrekeningen.filter((r) => r.kenmerk === e.kenmerk)].some(
            (r) => r.rekeningnummer === rekening.rekeningnummer,
          ),
      ),
      bekendgemaaktOp: this.#bekendmaking(o.aanvraag, o.besluit)?.bekendgemaaktOp ?? null,
      betrokkenen: [...new Set(wie.map((v) => v.actor))],
    };
  }

  /** Zoals de view `gesloten_inkomensdossier` van migraties 0109, 0112 en 0116. */
  #geslotenOp(aanvraag: string): string | null {
    const laatste = this.sluitingen.filter((s) => s.aanvraag === aanvraag).at(-1);
    if (laatste === undefined) return null;
    const { feit, betaling, tijdstip } = laatste;
    const opdracht = this.betaalopdrachten.find((o) => o.aanvraag === aanvraag && !this.#isVervangen(o));
    const past =
      feit === Math.max(...this.#feitenVan(aanvraag).map((f) => f.volgnummer)) &&
      !this.documenten.some((d) => d.aanvraag === aanvraag && d.toegevoegdOp > tijdstip) &&
      betaling === (opdracht?.kenmerk ?? null) &&
      (betaling === null ||
        this.betaalverloop[betaling]?.systeemstand === 'uitgevoerd' ||
        this.#afhandeling(betaling) !== null);
    return past ? tijdstip : null;
  }

  #geslotenZaak({ id, zaaknummer }: Inkomensaanvraag): readonly GeslotenZaak[] {
    const geslotenOp = this.#geslotenOp(id);
    const besluiten = this.besluiten.filter((b) => b.aanvraag === id).map((b) => b.besluit.kern);
    const [eerste] = besluiten;
    if (geslotenOp === null || eerste === undefined || isVervolgkern(eerste)) return [];
    const teruggevorderd = besluiten.some((kern) => kern.soort === 'terugvordering');
    const bekend = this.bekendmakingen.filter((b) => b.aanvraag === id);
    const bezwaarTot = laatsteBezwaardag(bekend.flatMap((b) => this.#bekendmaking(id, b.volgnummer) ?? []));
    return [{ id, zaaknummer, geslotenOp, eersteBesluit: eerste.soort, teruggevorderd, bezwaarTot }];
  }

  #opslag(gemeente: GemeenteId): Inkomenswerkopslag {
    const sloten = new Set<string>();
    const vergrendel = async (slot: string) => {
      if (this.bezet) throw new MeldingBezet();
      sloten.add(slot);
    };
    const eis = (slot: string) => {
      if (!sloten.has(slot)) throw new Error(`schrijven zonder lock op ${slot}`);
    };
    const teams = this.teams.filter((t) => t.gemeente === gemeente);
    const alles = () =>
      this.aanvragen
        .filter((a) => a.gemeente === gemeente)
        .map(({ aanvraag }): AanvraagMetToewijzing => {
          const [laatste] = this.toewijzingen
            .filter((t) => t.aanvraag === aanvraag.id)
            .sort((a, b) => b.nummer - a.nummer);
          return {
            ...aanvraag,
            toewijzing: laatste
              ? {
                  nummer: laatste.nummer,
                  consulent: laatste.consulent,
                  opgepakt: this.oppakkingen.some((o) => o.aanvraag === aanvraag.id && o.nummer === laatste.nummer),
                }
              : null,
            geslotenOp: this.#geslotenOp(aanvraag.id),
          };
        });
    const open = () => alles().filter((a) => a.geslotenOp === null);
    const vanHier = (id: string) => alles().some((a) => a.id === id);
    return {
      vergrendelTeam: (team) => vergrendel(`team ${team}`),
      vergrendelInwoner: async (persoon) => {
        // Andersom kan een deadlock geven (ADR-0048).
        if (alles().some((a) => sloten.has(a.id)))
          throw new Error('de lock op de inwoner komt vóór die op een aanvraag');
        await vergrendel(`inwoner ${persoon}`);
      },
      vergrendelAanvraag: vergrendel,
      aanvraag: async (id) => alles().find((a) => a.id === id),
      aanvragenBij: async (consulent) => open().filter((a) => a.toewijzing?.consulent === consulent),
      aanvragenInTeams: async (ids) => open().filter((a) => ids.includes(a.team)),
      teamsGeleidDoor: async (medewerker) =>
        teams.filter((t) => t.leiders.includes(medewerker)).map(({ id, naam }) => ({ id, naam })),
      consulentenVan: async (ids) =>
        teams
          .filter((t) => ids.includes(t.id))
          .flatMap((t) => t.consulenten.map((id) => ({ team: t.id, id, naam: this.namen[id] ?? null }))),
      openKennisgevingen: async (ids) =>
        this.openBerichten.flatMap(({ aanvraag, toegankelijkOp }) =>
          alles()
            .filter((a) => a.id === aanvraag && ids.includes(a.team))
            .map((a) => ({ zaak: a.id, zaaknummer: a.zaaknummer, toegankelijkOp })),
        ),
      heeftOpenMail: async (aanvraag) => this.openBerichten.some((b) => b.aanvraag === aanvraag),
      bewaarcategorieen: async () => this.bewaarcategorieen,
      geslotenZakenVan: async (ids) =>
        alles()
          .filter((a) => ids.includes(a.team))
          .flatMap((a) => this.#geslotenZaak(a)),
      geslotenZaak: async (id) =>
        alles()
          .filter((a) => a.id === id)
          .flatMap((a) => this.#geslotenZaak(a))[0],
      vernietigingsoordelen: async (ids) =>
        new Map(
          ids.map((id) => [
            id,
            this.vernietigingsoordelen.flatMap((o, i) =>
              o.aanvraag === id ? [{ ...o, volgnummer: i + 1, dag: dagInNederland(o.tijdstip) }] : [],
            ),
          ]),
        ),
      uitzonderingen: async (volgnummers) =>
        new Map(
          this.vernietigingsoordelen.flatMap((o, i) =>
            volgnummers.includes(i + 1) && o.reden !== null
              ? [[i + 1, { reden: o.reden, door: this.namen[o.actor] ?? null }] as const]
              : [],
          ),
        ),
      voegVernietigingsoordeelToe: async (oordeel) => {
        eis(oordeel.aanvraag);
        this.vernietigingsoordelen.push(oordeel);
      },
      voegSluitingToe: async (sluiting) => {
        eis(sluiting.aanvraag);
        this.sluitingen.push(sluiting);
      },
      voegToewijzingToe: async (toewijzing) => {
        eis(toewijzing.aanvraag);
        eis(`team ${alles().find((a) => a.id === toewijzing.aanvraag)?.team ?? ''}`);
        this.toewijzingen.push(toewijzing);
      },
      voegOppakkingToe: async (aanvraag, nummer) => {
        eis(aanvraag);
        this.oppakkingen.push({ aanvraag, nummer });
      },
      wieIs: async (persoon) => this.personen[persoon] ?? null,
      feiten: async (aanvraag) => this.#feitenVan(aanvraag),
      voegFeitToe: async (v, feit) => {
        eis(v.aanvraag);
        this.feiten[v.aanvraag] = [
          ...this.#feitenVan(v.aanvraag),
          { ...feit, herkomst: v.herkomst, vastgelegdOp: v.op },
        ];
      },
      raadsbesluiten: async (aanvraag) =>
        new Map(this.raadsbesluiten.filter((r) => r.aanvraag === aanvraag).map((r) => [r.volgnummer, r.besluit])),
      voegRaadsbesluitToe: async (aanvraag, volgnummer, besluit) => {
        eis(aanvraag);
        this.raadsbesluiten.push({ aanvraag, volgnummer, besluit });
      },
      melding: async (aanvraag) => this.meldingen.filter((m) => m.aanvraag === aanvraag).at(-1),
      voegMeldingToe: async ({ aanvraag }, volgnummer, melding) => {
        eis(aanvraag);
        this.meldingen.push({ aanvraag, volgnummer, ...melding });
      },
      laatsteBeoordeling: async (aanvraag) => this.beoordelingen.filter((b) => b.aanvraag === aanvraag).at(-1),
      voegBeoordelingToe: async (vastgelegd, versie, beoordeling) => {
        eis(vastgelegd.aanvraag);
        this.beoordelingen.push({ ...vastgelegd, versie, beoordeling });
      },
      laatsteBerekening: async (aanvraag) => this.berekeningen.filter((b) => b.aanvraag === aanvraag).at(-1),
      voegBerekeningToe: async (vastgelegd, berekening) => {
        eis(vastgelegd.aanvraag);
        this.berekeningen.push({ ...vastgelegd, ...berekening });
      },
      draagkrachtperioden: async (personen) => {
        const vanHen = this.draagkracht.filter((d) => d.personen.some((persoon) => personen.includes(persoon)));
        const sleutel = (d: (typeof vanHen)[number]) => `${d.periode.begin} ${[...d.personen].sort().join(' ')}`;
        return [...new Set(vanHen.map(sleutel))].map((periode) => {
          const bij = vanHen.filter((d) => sleutel(d) === periode);
          const laatste = bij.flatMap((d) => d.vaststelling ?? []).at(-1);
          const [eerste] = bij;
          if (laatste === undefined || eerste === undefined) throw new Error('een periode zonder vaststelling');
          return {
            ...eerste.periode,
            personen: eerste.personen,
            vaststelling: laatste.volgnummer,
            bedrag: laatste.bedrag,
            verbruik: bij.flatMap(({ aanvraag, eigenKosten, andereKosten }): Draagkrachtverbruik[] =>
              this.vernietigd.has(aanvraag)
                ? [{ aanvraag: null, bedrag: eigenKosten, herkomst: null }]
                : [{ aanvraag, bedrag: eigenKosten, herkomst: null }, ...andereKosten.map((k) => ({ aanvraag, ...k }))],
            ),
          };
        });
      },
      voegDraagkrachtverbruikToe: async (verbruik) => {
        for (const persoon of verbruik.personen) eis(`inwoner ${persoon}`);
        eis(verbruik.aanvraag);
        this.draagkracht.push(verbruik);
      },
      ondertekening: async () => this.ondertekening,
      signaalgrenzen: async () => this.signaalgrenzen,
      besluitstukken: async (aanvraag, volgnummer) => {
        const bij = (b: { aanvraag: string; volgnummer: number }) =>
          b.aanvraag === aanvraag && b.volgnummer === volgnummer;
        const concepten = this.concepten.filter(bij);
        const aanbiedingen = this.aanbiedingen.filter(bij);
        const concept = concepten.at(-1);
        return {
          concept,
          aanbieding: aanbiedingen.find((a) => a.versie === concept?.versie),
          ooitAangeboden: aanbiedingen.length > 0,
          terugsturing: this.terugsturingen.filter(bij).find((t) => t.versie === concept?.versie),
          besluit: this.besluiten.find(bij)?.besluit,
          bekendmaking: this.#bekendmaking(aanvraag, volgnummer),
          voorbereiders: [
            ...new Set(
              [
                ...[...this.beoordelingen, ...this.berekeningen].filter((v) => v.aanvraag === aanvraag),
                ...concepten,
                ...aanbiedingen,
              ].map((v) => v.actor),
            ),
          ],
        };
      },
      voegBesluitconceptToe: async (concept) => {
        eis(concept.aanvraag);
        this.concepten.push(concept);
      },
      voegInkomensaanbiedingToe: async (aanbieding) => {
        eis(aanbieding.aanvraag);
        this.aanbiedingen.push(aanbieding);
      },
      vastgesteldeBesluiten: async (aanvraag) =>
        this.besluiten
          .filter((b) => b.aanvraag === aanvraag)
          .map(({ volgnummer, besluit }) => ({
            volgnummer,
            besluit,
            bekendmaking: this.#bekendmaking(aanvraag, volgnummer),
          })),
      ooitAangeboden: async (aanvragen) =>
        new Set(this.aanbiedingen.filter((b) => aanvragen.includes(b.aanvraag)).map((b) => b.aanvraag)),
      afgerondeAanvragen: async () => this.afgerond,
      stapmomenten: async (ids) =>
        new Map(
          alles()
            .filter((a) => ids.includes(a.id))
            .map(({ id }) => {
              const van = <T extends { readonly aanvraag: string }>(rijen: readonly T[]) =>
                rijen.filter((r) => r.aanvraag === id);
              const laatste = (tijden: readonly string[]) => [...tijden].sort().at(-1) ?? null;
              const besluit = (rijen: readonly (Vastgelegd & { readonly volgnummer: number })[], later: boolean) =>
                laatste(
                  van(rijen)
                    .filter((r) => r.volgnummer > 1 === later)
                    .map((r) => r.tijdstip),
                );
              return [
                id,
                {
                  eersteConsulent: van(this.toewijzingen)[0]?.tijdstip ?? null,
                  aangeboden: besluit(this.aanbiedingen, false),
                  teruggestuurd: besluit(this.terugsturingen, false),
                  vastgesteld: besluit(this.besluiten, false),
                  laterAangeboden: besluit(this.aanbiedingen, true),
                  laterTeruggestuurd: besluit(this.terugsturingen, true),
                  nietBetaald: this.nietBetaaldOp[id] ?? null,
                  vervangendeOpdracht: laatste(
                    van(this.betaalopdrachten).flatMap((o) => (o.vervangt ? [o.tijdstip] : [])),
                  ),
                },
              ] as const;
            }),
        ),
      aanvragenMetAanbieding: async () =>
        alles().filter((a) =>
          this.aanbiedingen.some(
            (b) =>
              b.aanvraag === a.id && !this.besluiten.some((v) => v.aanvraag === a.id && v.volgnummer === b.volgnummer),
          ),
        ),
      feitBijBesluit: async (aanvraag) => {
        const eerste = this.besluiten.find((b) => b.aanvraag === aanvraag && b.volgnummer === 1);
        return (
          eerste &&
          this.concepten.find((c) => c.aanvraag === aanvraag && c.volgnummer === 1 && c.versie === eerste.versie)
            ?.rustOp.feit
        );
      },
      afhandelingen: async (aanvraag) =>
        new Map(
          this.afhandelingen
            .filter((a) => a.aanvraag === aanvraag)
            .map(({ feit, toelichting, tijdstip }) => [feit, { toelichting, tijdstip }]),
        ),
      voegAfhandelingToe: async (vastgelegd, feit, toelichting) => {
        eis(vastgelegd.aanvraag);
        this.afhandelingen.push({ ...vastgelegd, feit, toelichting });
      },
      volgendKenmerknummer: async () => ++this.kenmerknummer,
      voegInkomensbesluitToe: async (besluit) => {
        eis(besluit.aanvraag);
        this.besluiten.push(besluit);
      },
      voegBekendmakingToe: async (bekendmaking) => {
        eis(bekendmaking.aanvraag);
        this.bekendmakingen.push(bekendmaking);
      },
      voegVerzendverbeteringToe: async (verbetering) => {
        eis(verbetering.aanvraag);
        this.verzendverbeteringen.push(verbetering);
      },
      voegInkomensterugsturingToe: async (terugsturing) => {
        eis(terugsturing.aanvraag);
        this.terugsturingen.push(terugsturing);
      },
      aanvullingen: async (ids) =>
        new Map(
          this.aanvulverzoeken
            .filter((v) => ids.includes(v.aanvraag))
            .map(({ aanvraag, verzoek }) => [aanvraag, { verzoek, ontvangen: this.#ontvangen(aanvraag) }]),
        ),
      voegAanvulverzoekToe: async (aanvraag, actor, verzoek) => {
        eis(aanvraag);
        this.aanvulverzoeken.push({ aanvraag, actor, verzoek });
      },
      voegOntvangstToe: async ({ aanvraag, actor, tijdstip }, stuk) => {
        eis(aanvraag);
        this.ontvangsten.push({ aanvraag, actor, ...stuk, vastgelegdOp: tijdstip });
      },
      voegBerichtToe: async (bericht) => void this.berichten.push(bericht),
      inkomensrekening: async (aanvraag) =>
        this.inkomensrekeningen.filter((r) => r.aanvraag === aanvraag).at(-1) ??
        (this.zonderRekeningnummer.includes(aanvraag)
          ? undefined
          : { volgnummer: 1, rekeningnummer: this.rekeningen[aanvraag] ?? REKENING_VAN_NORA }),
      voegInkomensrekeningToe: async (rekening) => {
        eis(rekening.aanvraag);
        this.inkomensrekeningen.push(rekening);
      },
      vergrendelBetaling: async (kenmerk) => {
        // De volgorde van het betaalproces en de triggers: eerst de aanvraag.
        eis(this.betaalopdrachten.find((o) => o.kenmerk === kenmerk)?.aanvraag ?? '');
        await vergrendel(`betaling ${kenmerk}`);
      },
      voegBetaalopdrachtToe: async (opdracht) => {
        eis(opdracht.aanvraag);
        if (opdracht.vervangt !== null) eis(`betaling ${opdracht.vervangt}`);
        if (this.betaalopdrachten.some((o) => o.aanvraag === opdracht.aanvraag && o.vervangt === opdracht.vervangt)) {
          throw new Error('een tweede betaalopdracht bij dezelfde aanvraag');
        }
        // Zoals de trigger van migratie 0105: wat nog gewoon kan worden aangeboden, wordt niet vervangen.
        const oud = this.betaalopdrachten.find((o) => o.kenmerk === opdracht.vervangt);
        if (oud && this.betaalverloop[oud.kenmerk] === undefined && this.#bijBesluit(oud).bijBesluit) {
          throw new Error('een tweede betaalopdracht bij hetzelfde besluit');
        }
        this.betaalopdrachten.push(opdracht);
      },
      betaalopdracht: async (kenmerk) => {
        const gevonden = this.betaalopdrachten.find((o) => o.kenmerk === kenmerk && vanHier(o.aanvraag));
        return gevonden && this.#betaalopdracht(gevonden);
      },
      openBetaalopdrachten: async () =>
        this.betaalopdrachten
          .filter((o) => vanHier(o.aanvraag) && !this.#isVervangen(o))
          .map((o) => this.#betaalopdracht(o))
          .filter((o) => o.systeemstand !== 'uitgevoerd' && o.afhandeling === null),
      laatsteBetaalopdracht: async (aanvraag) => {
        const laatste = this.betaalopdrachten.find((o) => o.aanvraag === aanvraag && !this.#isVervangen(o));
        return laatste && this.#betaalopdracht(laatste);
      },
      uitgevoerdOp: async (kenmerk) => this.betaalverloop[kenmerk]?.uitgevoerdOp,
      geweigerdeRekeningnummers: async (aanvraag) =>
        this.betaalopdrachten
          .filter((o) => o.aanvraag === aanvraag)
          .map((o) => this.#betaalopdracht(o))
          .filter((o) => o.systeemstand === 'geweigerd' && o.weigerreden === 'rekeningnummer')
          .map((o) => o.rekening.rekeningnummer),
      betaalverlopen: async () => this.betaalverlopen,
      voegBetaalrekeningToe: async (rekening) => {
        eis(`betaling ${rekening.kenmerk}`);
        this.betaalrekeningen.push(rekening);
      },
      voegBetaalvrijgaveToe: async (vrijgave) => {
        eis(this.betaalopdrachten.find((o) => o.kenmerk === vrijgave.kenmerk)?.aanvraag ?? '');
        this.vrijgaven.push(vrijgave);
      },
      voegBetaalbeslissingToe: async (beslissing) => {
        eis(this.betaalopdrachten.find((o) => o.kenmerk === beslissing.kenmerk)?.aanvraag ?? '');
        this.betaalbeslissingen.push(beslissing);
      },
      voegBetaalafhandelingToe: async (afhandeling) => {
        eis(this.betaalopdrachten.find((o) => o.kenmerk === afhandeling.kenmerk)?.aanvraag ?? '');
        this.betaalafhandelingen.push(afhandeling);
      },
      vergrendelBetaalstop: () => vergrendel('betaalstop'),
      betaalstop: async () => {
        const laatste = this.betaalstops.at(-1);
        return laatste && { ...laatste, betalingenBekend: this.betaalstops.every((s) => s.betalingenBekend) };
      },
      betalingenNaHerstel: async () =>
        this.betaalopdrachten
          .filter((o) => vanHier(o.aanvraag) && !this.#isVervangen(o))
          .map((o) => ({
            opdracht: this.#betaalopdracht(o),
            vergelijking: this.vergelijkingen[o.kenmerk] ?? null,
            nagegaan: this.nagegaan.some((n) => n.kenmerk === o.kenmerk),
          }))
          .filter(
            ({ opdracht, vergelijking }) =>
              vergelijking !== null ||
              opdracht.zonderBesluit ||
              opdracht.systeemstand === null ||
              opdracht.systeemstand === 'aangenomen',
          ),
      gevondenBetalingen: async () => this.gevonden,
      aanvragenMetRekeningnummer: async (nummers) =>
        this.aanvragen
          .filter(({ aanvraag }) => vanHier(aanvraag.id))
          .map(({ aanvraag: { id, zaaknummer, datumVanOntvangst } }) => ({
            aanvraag: id,
            zaaknummer,
            datumVanOntvangst,
            rekeningnummer: this.rekeningen[id] ?? REKENING_VAN_NORA,
          }))
          .filter((a) => nummers.includes(a.rekeningnummer)),
      aanvraagMetZaaknummer: async (zaaknummer) =>
        this.aanvragen.find(({ aanvraag }) => vanHier(aanvraag.id) && aanvraag.zaaknummer === zaaknummer)?.aanvraag.id,
      // Zoals de trigger `gevonden_betaling_verwerk` van migratie 0106.
      voegUitkomstToe: async ({ kenmerk, aanvraag, actor, tijdstip }) => {
        eis('betaalstop');
        const betaling = this.gevonden.find((g) => g.kenmerk === kenmerk);
        if (betaling === undefined) throw new Error('geen gevonden betaling');
        this.gevonden = this.gevonden.map((g) => (g === betaling ? { ...g, uitkomst: { aanvraag } } : g));
        if (aanvraag === null) return;
        eis(aanvraag);
        const oud = this.betaalopdrachten.find((o) => o.aanvraag === aanvraag && !this.#isVervangen(o));
        const { naam, bedrag, rekeningnummer, ontvangenOp, stand } = betaling;
        const bij = { kenmerk, aanvraag, besluit: oud?.besluit ?? 1, vervangt: oud?.kenmerk ?? null };
        this.betaalopdrachten.push({ ...bij, naam, bedrag, rekeningnummer, actor: 'betaler', tijdstip: ontvangenOp });
        this.betaalverloop[kenmerk] = { pogingen: [], systeemstand: stand, weigerreden: null };
        this.nagegaan.push({ stop: this.betaalstops.at(-1)?.id ?? '', kenmerk, actor, tijdstip });
      },
      voegNagegaanToe: async (nagegaan) => {
        eis('betaalstop');
        this.nagegaan.push(nagegaan);
      },
      hervatBetalen: async (door) => {
        eis('betaalstop');
        this.hervattingen.push(...this.betaalstops.map(({ id }) => ({ ...door, stop: id })));
        this.betaalstops = [];
      },
      parameters: async () => this.parameters,
      documenten: async (aanvraag) => this.documenten.filter((d) => d.aanvraag === aanvraag),
      voegDocumentToe: async (document) => {
        eis(document.aanvraag);
        this.documenten.push(document);
      },
      nakomendeStukken: async (aanvraag) => {
        const eerste = this.besluiten.find((b) => b.aanvraag === aanvraag && b.volgnummer === 1);
        return this.documenten
          .filter((d) => d.aanvraag === aanvraag && eerste !== undefined && d.toegevoegdOp > eerste.tijdstip)
          .map(({ id, soort, herkomst, toegevoegdOp }) => {
            const gedaan = this.stukafhandelingen.find((a) => a.stuk === id);
            const afgehandeld = gedaan ? { ...gedaan.afhandeling, tijdstip: gedaan.tijdstip } : null;
            return { id, soort, herkomst, toegevoegdOp, afgehandeld };
          });
      },
      voegStukafhandelingToe: async (vastgelegd, stuk, afhandeling) => {
        eis(vastgelegd.aanvraag);
        this.stukafhandelingen.push({ ...vastgelegd, stuk, afhandeling });
      },
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
  }
}

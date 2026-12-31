import { DOMEINEN, type Domein } from '../../autorisatie/domain/doelomschrijving.js';
import { geldendOp as productOp, periodenUit, type Productrij } from '../../berichtenverkeer/domain/aanbod.js';
import {
  blijftGelden,
  invoerfouten,
  laatsteOver,
  nieuweRijen,
  type Parameterinvoer,
  teHoogDrempelbedrag,
} from '../../inkomen/domain/parameterinvoer.js';
import { INKOMENSRESULTATEN, type Inkomensresultaat } from '../../inkomen/domain/bewaring.js';
import { PARAMETERS, type Parameterrij } from '../../inkomen/domain/parameters.js';
import {
  type Controle,
  type Controlerij,
  CONTROLES,
  laatsteNummer as laatsteControlenummer,
  staatAan,
} from '../../controle/domain/controle.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  grensOp,
  KADERS,
  laatsteNummer,
  type Signaalgrensrij,
  TERMIJNEN,
  type Termijn,
} from '../../signaalgrens/domain/signaalgrens.js';
import type { Verdeelsoort } from '../../wmo-melding/domain/verdeelregel.js';
import { laatsteWijknummer, teamOp, type Wijkteamrij } from '../../wmo-melding/domain/wijkteam.js';
import type { Verdeelkeuze } from './verdeelregel-wijzigen.js';
import { zoekvorm } from './aanbod-wijzigen.js';
import { geldendOp, isZelfdeOndertekening, type Ondertekeningsrij } from '../../ondertekening/domain/ondertekening.js';

// R-050 Een gemeente inrichten uit een bestand (docs/context/wmo-melding/regels.md; ADR-0051, aanvulling 2026-12-25, AUD-050; akkoord van
// Matthijs op 2026-12-25). Eigen productregel [P]. Hier staat wat er aan het bestand niet klopt (`fouten`) en wat er zou veranderen
// (`vergelijk`). Er gaat nooit iets weg: wat niet in het bestand staat, blijft staan en komt in het verslag. Wat de gemeente zelf beheert, vult het
// bestand alleen als er nog niets staat: de ondertekening (R-074), het aanbod (R-075), hoe een team verdeelt (R-076), het team van een wijk (R-082), de signaalgrenzen (R-077), de controles (R-078),
// de naam van een team en het team voor nieuwe zaken (R-023); ADR-0052.

/** Wie voor een domein nieuwe zaken krijgt en wie er ondertekent. */
export interface Domeininstelling {
  readonly team: string;
  readonly functie: string;
  readonly mandaatbesluit: string;
}

export interface Product {
  readonly aanbieder: string;
  readonly categorie: string;
  readonly code: string;
  readonly laatsteDag: string | null;
}

export interface Verdeelregel {
  readonly team: string;
  readonly soort: Verdeelkeuze;
}

export interface Inrichtingsbestand {
  readonly gemeente: string;
  readonly teams: readonly { readonly id: string; readonly naam: string; readonly domein: Domein }[];
  readonly instelling: {
    readonly gemeentecode: string;
    readonly toets: 'altijd' | 'nooit';
    readonly voorbereiderMagVaststellen: boolean;
    readonly meldenNamensAnder: boolean;
    readonly wmo: Domeininstelling;
    /** null: deze gemeente gebruikt het platform niet voor Jeugd. */
    readonly jeugd:
      | (Domeininstelling & {
          /** Het artikel uit de verordening over eigen mogelijkheden (R-093 van jeugd). null: het bestand zegt er niets over. */
          readonly artikelVerordening: string | null;
        })
      | null;
    /**
     * null: deze gemeente gebruikt het platform niet voor Inkomen. Het beleid telt voor de draagkracht en het drempelbedrag (R-065 en R-066 van
     * inkomen); de landelijke bedragen komen uit `infra/normen/inkomen.json`.
     */
    readonly inkomen: (Domeininstelling & { readonly beleid: readonly Parameterinvoer[] }) | null;
  };
  readonly aanbieders: readonly {
    readonly id: string;
    readonly naam: string;
    readonly agbCode: string;
    readonly laatsteDag: string | null;
  }[];
  /** De voorzieningen van de Wmo. Die van Jeugd zijn voor elke gemeente gelijk (R-037 van jeugd). */
  readonly voorzieningen: readonly { readonly id: string; readonly naam: string; readonly product: Product }[];
  readonly jeugdproducten: readonly (Product & { readonly voorziening: string })[];
  readonly bewaarcategorieen: readonly {
    readonly domein: Domein;
    readonly nummer: string;
    readonly omschrijving: string;
    /** In jaren of in weken; het andere is null. Weken alleen bij Inkomen (migratie 0110). */
    readonly jaren: number | null;
    readonly weken: number | null;
    readonly grondslag: string;
    /** Bij de Wmo en Jeugd altijd `verstrekt`. */
    readonly resultaat: Inkomensresultaat;
  }[];
  readonly verdeelregels: readonly Verdeelregel[];
  /** Welk team de nieuwe meldingen uit een wijk krijgt (R-082). De wijk hoeft nog niet te zijn ingelezen (R-081). */
  readonly wijkteams: readonly { readonly wijkcode: string; readonly team: string }[];
  /** Vanaf hoeveel dagen een termijn op `let op` staat (R-077). Voor een termijn die er niet in staat, geldt het vaste aantal. */
  readonly signaalgrenzen: readonly { readonly termijn: Termijn; readonly dagen: number }[];
}

export type Waarde = string | number | boolean | null;
export type Rij = Readonly<Record<string, Waarde>>;

/** De tabellen die het bestand vult, met hun sleutel, in de volgorde waarin een rij naar een eerdere mag verwijzen. */
export const SLEUTELS = {
  team: ['id'],
  aanbieder: ['id'],
  voorziening: ['id'],
  voorziening_product: ['voorziening'],
  jeugdproduct: ['voorziening', 'aanbieder'],
  gemeente_instelling: [],
  bewaarcategorie: ['nummer'],
} as const satisfies Readonly<Record<string, readonly string[]>>;

export type Tabel = keyof typeof SLEUTELS;
export const TABELLEN = Object.keys(SLEUTELS) as readonly Tabel[];
/** De tabellen die alleen groeien, met een ingangsdag per rij (migratie 0119). */
export type Producttabel = 'voorziening_product' | 'jeugdproduct';
const isProducttabel = (tabel: Tabel): tabel is Producttabel =>
  tabel === 'voorziening_product' || tabel === 'jeugdproduct';

/** De kolommen die het bestand vult; een test houdt ze gelijk aan `rijenUit`, en `scripts/ci/test-inrichten.sh` aan de database. */
export const KOLOMMEN: Readonly<Record<Tabel, readonly string[]>> = {
  team: ['id', 'naam', 'domein'],
  aanbieder: ['id', 'naam', 'agb_code', 'laatste_dag'],
  voorziening: ['id', 'naam'],
  voorziening_product: ['voorziening', 'aanbieder', 'categorie', 'code', 'geldt_van', 'laatste_dag'],
  jeugdproduct: ['voorziening', 'aanbieder', 'categorie', 'code', 'geldt_van', 'laatste_dag'],
  gemeente_instelling: ['gemeentecode', 'wmo_team', 'jeugdteam', 'inkomensteam', 'jeugd_verordening_artikel'],
  bewaarcategorie: [
    'nummer',
    'domein',
    'omschrijving',
    'bewaartermijn_jaren',
    'bewaartermijn_weken',
    'grondslag',
    'resultaat',
  ],
};

/** Hoe een team vandaag verdeelt (R-076). Alleen de teams waar ooit iets voor is vastgelegd. */
export interface GeldendeVerdeelregel {
  readonly team: string;
  readonly soort: Verdeelsoort;
  /** De laatst vastgelegde versie, ook als die nog moet ingaan of is ingetrokken; de volgende komt daarboven. */
  readonly hoogsteVersie: number;
  /** Of er ooit een ingangsdag is vastgelegd: dan geldt een versie zonder dag niet meer vanzelf. */
  readonly metIngangsdag: boolean;
}

/** Wat er nu in de database van de gemeente staat. */
export interface Stand {
  readonly rijen: Readonly<Record<Exclude<Tabel, Producttabel>, readonly Rij[]>>;
  /** Alles wat er over de producten is vastgelegd, ook wat nog moet ingaan (R-075); `object` is de sleutel uit `SLEUTELS`. */
  readonly producten: readonly (Productrij & { readonly tabel: Producttabel; readonly object: string })[];
  readonly verdeelregels: readonly GeldendeVerdeelregel[];
  /** Alles wat er over de teams van de wijken is vastgelegd, ook wat nog moet ingaan (R-082). */
  readonly wijkteams: readonly Wijkteamrij[];
  /** De bedragen en percentages van Inkomen, ook de landelijke (ADR-0048). */
  readonly parameters: readonly Parameterrij[];
  /** Alles wat er over de signaalgrenzen is vastgelegd, ook wat nog moet ingaan (R-077). */
  readonly signaalgrenzen: readonly Signaalgrensrij[];
  /** Alles wat er over de controles is vastgelegd, ook wat nog moet ingaan (R-078). */
  readonly controles: readonly Controlerij[];
  /** Alles wat er over de ondertekening is vastgelegd, ook wat nog moet ingaan (R-074). */
  readonly ondertekeningen: readonly (Ondertekeningsrij & { readonly domein: Domein })[];
}

export interface Wijziging {
  readonly soort: 'toevoegen' | 'wijzigen';
  readonly tabel: Tabel | 'verdeelregel' | 'wijkteam' | 'parameter' | 'ondertekening' | 'signaalgrens' | 'controle';
  /** De sleutel zoals in de geschiedenis (migratie 0065): de kolommen met een `/` ertussen. */
  readonly object: string;
  /** Bij toevoegen de hele rij, bij wijzigen alleen de kolommen die anders worden. */
  readonly waarden: Rij;
  /** Bij wijzigen: wat er nu staat, en welke rij het is. */
  readonly was: Rij;
  readonly sleutel: Rij;
}

/** Iets wat de gemeente zelf anders instelde dan het bestand. */
export interface Afwijking {
  readonly tabel: string;
  readonly object: string;
  /** Wat er nu geldt, en wat er in het bestand staat; alleen wat verschilt. */
  readonly nu: Rij;
  readonly bestand: Rij;
}

/** Waar de vergelijking van uitgaat. */
export interface Uitgangspunt {
  readonly vandaag: Kalenderdatum;
  /** Voor een noodgeval: zet ook goed wat de gemeente zelf beheert, vanaf vandaag. */
  readonly ookVanDeGemeente: boolean;
}

export interface Verschil {
  readonly wijzigingen: readonly Wijziging[];
  /** Zoveel onderdelen uit het bestand staan er al precies zo. */
  readonly ongewijzigd: number;
  /** Staat in de database en niet in het bestand. */
  readonly blijft: readonly { readonly tabel: string; readonly object: string }[];
  /** Beheert de gemeente zelf en is anders dan in het bestand; dat blijft zo, tenzij de opdracht anders zegt. */
  readonly vanDeGemeente: readonly Afwijking[];
  /** Wat de database nooit toestaat; dan verandert er niets. */
  readonly fouten: readonly string[];
}

/** De rijen die het bestand beschrijft, per tabel. */
export function rijenUit(bestand: Inrichtingsbestand): Readonly<Record<Tabel, readonly Rij[]>> {
  const { instelling } = bestand;
  const product = (p: Product) => ({
    aanbieder: p.aanbieder,
    categorie: p.categorie,
    code: p.code,
    // Zonder ingangsdag geldt een product vanaf het begin.
    geldt_van: null,
    laatste_dag: p.laatsteDag,
  });
  return {
    team: bestand.teams.map(({ id, naam, domein }) => ({ id, naam, domein })),
    aanbieder: bestand.aanbieders.map((a) => ({
      id: a.id,
      naam: a.naam,
      agb_code: a.agbCode,
      laatste_dag: a.laatsteDag,
    })),
    voorziening: bestand.voorzieningen.map(({ id, naam }) => ({ id, naam })),
    voorziening_product: bestand.voorzieningen.map((v) => ({ voorziening: v.id, ...product(v.product) })),
    jeugdproduct: bestand.jeugdproducten.map((p) => ({ voorziening: p.voorziening, ...product(p) })),
    gemeente_instelling: [
      {
        gemeentecode: instelling.gemeentecode,
        wmo_team: instelling.wmo.team,
        jeugdteam: instelling.jeugd?.team ?? null,
        inkomensteam: instelling.inkomen?.team ?? null,
        // Zegt het bestand er niets over, dan blijft staan wat er staat.
        ...(instelling.jeugd?.artikelVerordening == null
          ? {}
          : { jeugd_verordening_artikel: instelling.jeugd.artikelVerordening }),
      },
    ],
    bewaarcategorie: bestand.bewaarcategorieen.map((c) => ({
      nummer: c.nummer,
      domein: c.domein,
      omschrijving: c.omschrijving,
      bewaartermijn_jaren: c.jaren,
      bewaartermijn_weken: c.weken,
      grondslag: c.grondslag,
      resultaat: c.resultaat,
    })),
  };
}

const dubbel = (waarden: readonly string[]): string[] => [
  ...new Set(waarden.filter((w, i) => waarden.indexOf(w) !== i)),
];

/** Wat er in het bestand zelf niet klopt of ontbreekt. Leeg: het bestand is te gebruiken. */
export function fouten(bestand: Inrichtingsbestand): string[] {
  const {
    teams,
    aanbieders,
    voorzieningen,
    jeugdproducten,
    bewaarcategorieen,
    verdeelregels,
    wijkteams,
    signaalgrenzen,
    instelling,
  } = bestand;
  const uit: string[] = [];
  const uniek = (wat: string, waarden: readonly string[]) => {
    for (const w of dubbel(waarden)) uit.push(`${wat} ${w} staat er twee keer in`);
  };
  uniek(
    'team',
    teams.map((t) => t.id),
  );
  uniek(
    'aanbieder',
    aanbieders.map((a) => a.id),
  );
  uniek(
    'AGB-code',
    aanbieders.map((a) => a.agbCode),
  );
  uniek(
    'voorziening',
    voorzieningen.map((v) => v.id),
  );
  uniek(
    'jeugdproduct',
    jeugdproducten.map((p) => `${p.voorziening}/${p.aanbieder}`),
  );
  uniek(
    'bewaarcategorie',
    bewaarcategorieen.map((c) => c.nummer),
  );
  uniek(
    'verdeelregel voor team',
    verdeelregels.map((r) => r.team),
  );
  uniek(
    'signaalgrens',
    signaalgrenzen.map((g) => g.termijn),
  );
  for (const { termijn, dagen } of signaalgrenzen) {
    const { domein, laagste, hoogste } = KADERS[termijn];
    if (dagen < laagste || dagen > hoogste)
      uit.push(`signaalgrens ${termijn}: van ${laagste} tot en met ${hoogste} dagen`);
    if (instelling[domein] === null)
      uit.push(`signaalgrens ${termijn}: deze gemeente heeft geen instelling voor ${domein}`);
  }
  uniek(
    'wijk',
    wijkteams.map((w) => w.wijkcode),
  );

  const domeinVan = new Map(teams.map((t) => [t.id, t.domein]));
  const teamVan = (waar: string, team: string, domein: Domein) => {
    const gevonden = domeinVan.get(team);
    if (gevonden === undefined) uit.push(`${waar}: team ${team} staat niet bij teams`);
    else if (gevonden !== domein) uit.push(`${waar}: team ${team} is geen team van ${domein}`);
  };
  teamVan('instelling.wmo', instelling.wmo.team, 'wmo');
  if (instelling.jeugd !== null) teamVan('instelling.jeugd', instelling.jeugd.team, 'jeugd');
  if (instelling.inkomen !== null) {
    teamVan('instelling.inkomen', instelling.inkomen.team, 'inkomen');
    uit.push(
      ...invoerfouten(instelling.inkomen.beleid, 'gemeente').map((fout) => `instelling.inkomen.beleid: ${fout}`),
    );
  }
  // Alleen de Wmo verdeelt met een regel (R-009); bij Jeugd verdeelt de jeugdteamleider (R-041 van jeugd).
  for (const r of verdeelregels) teamVan('verdeelregels', r.team, 'wmo');
  for (const w of wijkteams) {
    teamVan(`wijkteams: ${w.wijkcode}`, w.team, 'wmo');
    if (!w.wijkcode.startsWith(instelling.gemeentecode))
      uit.push(`wijkteams: wijk ${w.wijkcode} hoort niet bij gemeentecode ${instelling.gemeentecode}`);
  }

  const bekend = new Set(aanbieders.map((a) => a.id));
  for (const { waar, aanbieder } of [
    ...voorzieningen.map((v) => ({ waar: `voorziening ${v.id}`, aanbieder: v.product.aanbieder })),
    ...jeugdproducten.map((p) => ({ waar: `jeugdproduct ${p.voorziening}`, aanbieder: p.aanbieder })),
  ]) {
    if (!bekend.has(aanbieder)) uit.push(`${waar}: aanbieder ${aanbieder} staat niet bij aanbieders`);
  }

  // Zonder categorie blijft de vernietigingslijst van een domein leeg, zonder melding (R-034 van archief; AUD-050).
  const categorieen = (domein: Domein) => bewaarcategorieen.filter((c) => c.domein === domein).length;
  for (const c of bewaarcategorieen) {
    if ((c.jaren === null) === (c.weken === null))
      uit.push(`bewaarcategorie ${c.nummer}: een termijn in jaren of in weken`);
    else if (c.domein !== 'inkomen' && (c.jaren === null || c.resultaat !== 'verstrekt'))
      uit.push(`bewaarcategorie ${c.nummer}: bij ${c.domein} alleen 'verstrekt', en in jaren`);
  }
  if (categorieen('wmo') !== 1) uit.push('bewaarcategorieen: precies één voor wmo');
  if (instelling.jeugd === null) {
    if (jeugdproducten.length > 0) uit.push('jeugdproducten: deze gemeente heeft geen instelling voor jeugd');
    if (categorieen('jeugd') > 0) uit.push('bewaarcategorieen: deze gemeente heeft geen instelling voor jeugd');
  } else {
    if (jeugdproducten.length === 0)
      uit.push('jeugdproducten: minstens één, want de gemeente heeft een instelling voor jeugd');
    if (categorieen('jeugd') !== 1) uit.push('bewaarcategorieen: precies één voor jeugd');
  }
  // Inkomen heeft een termijn per resultaat (R-071 van inkomen).
  if (instelling.inkomen === null) {
    if (categorieen('inkomen') > 0) uit.push('bewaarcategorieen: deze gemeente heeft geen instelling voor inkomen');
  } else {
    for (const resultaat of INKOMENSRESULTATEN) {
      const aantal = bewaarcategorieen.filter((c) => c.domein === 'inkomen' && c.resultaat === resultaat).length;
      if (aantal !== 1) uit.push(`bewaarcategorieen: precies één voor inkomen met resultaat ${resultaat}`);
    }
  }
  return uit;
}

const objectVan = (tabel: Tabel, rij: Rij): string =>
  SLEUTELS[tabel].length === 0 ? tabel : SLEUTELS[tabel].map((k) => String(rij[k])).join('/');

const toevoegen = (tabel: Wijziging['tabel'], object: string, waarden: Rij): Wijziging => ({
  soort: 'toevoegen',
  tabel,
  object,
  waarden,
  was: {},
  sleutel: {},
});

/** Een andere verdeelregel is altijd een nieuwe versie (R-009, AUD-097). */
function verdeelregelwijziging(
  { team, soort }: Verdeelregel,
  versie: number,
  geldtVan: Kalenderdatum | null,
): Wijziging {
  const id = `verdeelregel-${team}`;
  return toevoegen('verdeelregel', `${id}/${versie}`, { id, versie, team, soort, geldt_van: geldtVan });
}

/** Het beleid van Inkomen verandert nooit: iets anders is een nieuwe rij, en de laatst geregistreerde telt (ADR-0048). */
const parametertoevoeging = (p: Parameterinvoer): Wijziging =>
  toevoegen('parameter', `${p.naam}/${p.geldtVan}`, {
    naam: p.naam,
    niveau: PARAMETERS[p.naam].niveau,
    eenheid: PARAMETERS[p.naam].eenheid,
    waarde: p.waarde,
    geldt_van: p.geldtVan,
    geldt_tot_en_met: p.geldtTotEnMet,
    bron: p.bron,
  });

/** Wat niet kan, omdat er al iets staat dat nooit verandert, niet weggaat of dezelfde naam heeft. */
function botsingen(stand: Stand, bestand: Inrichtingsbestand, uitgangspunt: Uitgangspunt): string[] {
  const uit: string[] = [];
  for (const t of bestand.teams) {
    const nu = stand.rijen.team.find((r) => r.id === t.id);
    if (nu !== undefined && nu.domein !== t.domein) {
      uit.push(`team ${t.id} is van ${String(nu.domein)}; het domein van een team verandert nooit`);
    }
  }
  for (const a of bestand.aanbieders) {
    const ander = stand.rijen.aanbieder.find((r) => r.agb_code === a.agbCode && r.id !== a.id);
    if (ander !== undefined)
      uit.push(`aanbieder ${a.id}: AGB-code ${a.agbCode} hoort al bij aanbieder ${String(ander.id)}`);
  }
  // De gemeente kan de voorziening zelf al hebben toegevoegd (R-075): twee met dezelfde naam kan een inwoner niet uit elkaar houden.
  const { voorziening } = stand.rijen;
  for (const v of bestand.voorzieningen) {
    const ander = voorziening.find((r) => r.id !== v.id && zoekvorm(String(r.naam)) === zoekvorm(v.naam));
    if (ander !== undefined && !voorziening.some((r) => r.id === v.id))
      uit.push(`voorziening ${v.id}: de naam ${v.naam} hoort al bij voorziening ${String(ander.id)}`);
  }
  for (const c of bestand.bewaarcategorieen) {
    const ander = stand.rijen.bewaarcategorie.find(
      (r) => r.domein === c.domein && r.resultaat === c.resultaat && r.nummer !== c.nummer,
    );
    if (ander !== undefined) {
      uit.push(
        `bewaarcategorie ${c.nummer}: ${c.domein} heeft al categorie ${String(ander.nummer)}, en die gaat niet weg`,
      );
    }
  }
  // Beleid dat het bestand niet invult, houdt de rest niet tegen.
  const beleid = vultBeleid(stand, uitgangspunt) ? (bestand.instelling.inkomen?.beleid ?? []) : [];
  for (const p of teHoogDrempelbedrag(stand.parameters, beleid)) {
    uit.push(`eigen drempelbedrag vanaf ${p.geldtVan}: hoger dan het landelijke bedrag van die periode`);
  }
  return uit;
}

type Deel = Omit<Verschil, 'fouten'>;
const alleen = (bron: Rij, kolommen: readonly string[]): Rij =>
  Object.fromEntries(kolommen.map((kolom) => [kolom, bron[kolom] ?? null]));

/** De kolommen die de gemeente zelf beheert. Een AGB-code niet: die staat voor de gemeente vast, dus een fout erin verbetert alleen het bestand. */
const VAN_DE_GEMEENTE: Readonly<Record<string, readonly string[]>> = {
  team: ['naam'],
  aanbieder: ['naam', 'laatste_dag'],
  voorziening: ['naam'],
  gemeente_instelling: ['wmo_team', 'jeugdteam', 'inkomensteam'],
};

/** R-050: een tabel waarvan elke rij uit het bestand hoogstens één keer in de database staat. */
function tabelverschil(
  tabel: Exclude<Tabel, Producttabel>,
  stand: Stand,
  gewenst: readonly Rij[],
  { ookVanDeGemeente }: Uitgangspunt,
): Deel {
  const wijzigingen: Wijziging[] = [];
  const vanDeGemeente: Afwijking[] = [];
  let ongewijzigd = 0;
  const nu = new Map(stand.rijen[tabel].map((rij) => [objectVan(tabel, rij), rij]));
  // Zonder instelling is de gemeente nog nooit ingericht: de naam van het standaardteam komt dan van migratie 0004.
  const laatStaan = !ookVanDeGemeente && stand.rijen.gemeente_instelling.length > 0;
  for (const rij of gewenst) {
    const object = objectVan(tabel, rij);
    const staand = nu.get(object);
    nu.delete(object);
    if (staand === undefined) {
      wijzigingen.push(toevoegen(tabel, object, rij));
      continue;
    }
    // Welk team nieuwe zaken krijgt, kiest de gemeente. Of ze een domein gebruikt, niet: dan is het team leeg, nu of in het bestand.
    const isEigen = (kolom: string) =>
      laatStaan &&
      VAN_DE_GEMEENTE[tabel]?.includes(kolom) === true &&
      (tabel !== 'gemeente_instelling' || (staand[kolom] !== null && rij[kolom] !== null));
    const anders = Object.keys(rij).filter((kolom) => rij[kolom] !== staand[kolom]);
    const eigen = anders.filter(isEigen);
    const over = anders.filter((kolom) => !eigen.includes(kolom));
    if (anders.length === 0) ongewijzigd += 1;
    if (eigen.length > 0) {
      vanDeGemeente.push({ tabel, object, nu: alleen(staand, eigen), bestand: alleen(rij, eigen) });
    }
    if (over.length > 0) {
      const sleutel = alleen(rij, SLEUTELS[tabel]);
      wijzigingen.push({
        soort: 'wijzigen',
        tabel,
        object,
        waarden: alleen(rij, over),
        was: alleen(staand, over),
        sleutel,
      });
    }
  }
  return { wijzigingen, ongewijzigd, blijft: [...nu.keys()].map((object) => ({ tabel, object })), vanDeGemeente };
}

/** R-075: een product verandert nooit. In een noodgeval komt er een rij bij die vandaag ingaat; wat er later ingaat, blijft gepland. */
function productverschil(
  tabel: Producttabel,
  stand: Stand,
  gewenst: readonly Rij[],
  { vandaag, ookVanDeGemeente }: Uitgangspunt,
): Deel & Pick<Verschil, 'fouten'> {
  const wijzigingen: Wijziging[] = [];
  const vanDeGemeente: Afwijking[] = [];
  const fouten: string[] = [];
  let ongewijzigd = 0;
  const rijen = stand.producten.filter((p) => p.tabel === tabel);
  for (const rij of gewenst) {
    const object = objectVan(tabel, rij);
    const vastgelegd = rijen.filter((p) => p.object === object);
    if (vastgelegd.length === 0) {
      wijzigingen.push(toevoegen(tabel, object, rij));
      continue;
    }
    const geldend = productOp(periodenUit(vastgelegd), vandaag);
    const nu: Rij = {
      aanbieder: geldend?.aanbieder ?? null,
      categorie: geldend?.categorie ?? null,
      code: geldend?.code ?? null,
      laatste_dag: geldend?.laatsteDag ?? null,
    };
    const anders = Object.keys(nu).filter((kolom) => rij[kolom] !== nu[kolom]);
    const laatsteDag = rij['laatste_dag'];
    if (anders.length === 0) ongewijzigd += 1;
    else if (!ookVanDeGemeente) {
      vanDeGemeente.push({ tabel, object, nu: alleen(nu, anders), bestand: alleen(rij, anders) });
    } else if (typeof laatsteDag === 'string' && laatsteDag < vandaag) {
      fouten.push(`${tabel} ${object}: de laatste dag ${laatsteDag} is voorbij, en het product zou vandaag ingaan`);
    } else wijzigingen.push(toevoegen(tabel, object, { ...rij, geldt_van: vandaag }));
  }
  const inBestand = new Set(gewenst.map((rij) => objectVan(tabel, rij)));
  const blijft = [...new Set(rijen.map((p) => p.object))].filter((object) => !inBestand.has(object));
  return {
    wijzigingen,
    ongewijzigd,
    blijft: blijft.map((object) => ({ tabel, object })),
    vanDeGemeente,
    fouten,
  };
}

/** R-074: per domein de ondertekening uit het bestand, naast wat de gemeente vastlegde. */
function ondertekeningsverschil(
  stand: Stand,
  bestand: Inrichtingsbestand,
  { vandaag, ookVanDeGemeente }: Uitgangspunt,
): Deel {
  const wijzigingen: Wijziging[] = [];
  const blijft: { tabel: string; object: string }[] = [];
  const vanDeGemeente: Afwijking[] = [];
  let ongewijzigd = 0;
  for (const domein of DOMEINEN) {
    const rijen = stand.ondertekeningen.filter((o) => o.domein === domein);
    const instelling = bestand.instelling[domein];
    if (instelling === null) {
      if (rijen.length > 0) blijft.push({ tabel: 'ondertekening', object: domein });
      continue;
    }
    const gewenst = { functie: instelling.functie, mandaatbesluit: instelling.mandaatbesluit };
    const nu = geldendOp(rijen, vandaag);
    if (isZelfdeOndertekening(nu, gewenst)) ongewijzigd += 1;
    else if (rijen.length === 0 || ookVanDeGemeente) {
      wijzigingen.push(toevoegen('ondertekening', domein, { domein, geldt_van: vandaag, ...gewenst }));
    } else {
      const anders = (['functie', 'mandaatbesluit'] as const).filter((k) => nu[k] !== gewenst[k]);
      vanDeGemeente.push({
        tabel: 'ondertekening',
        object: domein,
        nu: alleen({ ...nu }, anders),
        bestand: alleen(gewenst, anders),
      });
    }
  }
  return { wijzigingen, ongewijzigd, blijft, vanDeGemeente };
}

/** R-076: hoe een team verdeelt, kiest de gemeente. */
function verdeelregelverschil(
  stand: Stand,
  bestand: Inrichtingsbestand,
  { vandaag, ookVanDeGemeente }: Uitgangspunt,
): Deel {
  const wijzigingen: Wijziging[] = [];
  const vanDeGemeente: Afwijking[] = [];
  let ongewijzigd = 0;
  for (const regel of bestand.verdeelregels) {
    const nu = stand.verdeelregels.find((r) => r.team === regel.team);
    if ((nu?.soort ?? 'geen') === regel.soort) ongewijzigd += 1;
    // De eerste regel van een team geldt vanaf het begin.
    else if (nu === undefined) wijzigingen.push(verdeelregelwijziging(regel, 1, null));
    else if (ookVanDeGemeente) wijzigingen.push(verdeelregelwijziging(regel, nu.hoogsteVersie + 1, vandaag));
    else {
      vanDeGemeente.push({
        tabel: 'verdeelregel',
        object: `team ${regel.team}`,
        nu: { soort: nu.soort },
        bestand: { soort: regel.soort },
      });
    }
  }
  const blijft = stand.verdeelregels
    .filter((nu) => nu.soort !== 'geen' && !bestand.verdeelregels.some((r) => r.team === nu.team))
    .map((nu) => ({ tabel: 'verdeelregel', object: `team ${nu.team}` }));
  return { wijzigingen, ongewijzigd, blijft, vanDeGemeente };
}

/** R-082: het bestand vult het team van een wijk alleen als de gemeente er nog nooit iets over vastlegde. */
function wijkteamverschil(
  { wijkteams: rijen }: Stand,
  bestand: Inrichtingsbestand,
  { vandaag, ookVanDeGemeente }: Uitgangspunt,
): Deel {
  const wijzigingen: Wijziging[] = [];
  const vanDeGemeente: Afwijking[] = [];
  let ongewijzigd = 0;
  for (const { wijkcode, team } of bestand.wijkteams) {
    const nu = teamOp(rijen, wijkcode, vandaag);
    if (nu === team) ongewijzigd += 1;
    else if (laatsteWijknummer(rijen, wijkcode) === 0 || ookVanDeGemeente) {
      wijzigingen.push(toevoegen('wijkteam', wijkcode, { wijkcode, geldt_van: vandaag, team }));
    } else vanDeGemeente.push({ tabel: 'wijkteam', object: wijkcode, nu: { team: nu }, bestand: { team } });
  }
  const blijft = [...new Set(rijen.map((r) => r.wijkcode))]
    .filter((wijkcode) => !bestand.wijkteams.some((w) => w.wijkcode === wijkcode))
    .map((object) => ({ tabel: 'wijkteam', object }));
  return { wijzigingen, ongewijzigd, blijft, vanDeGemeente };
}

/** Of een controle volgens het bestand aan staat. */
const controlesUit = (instelling: Inrichtingsbestand['instelling']): Readonly<Record<Controle, boolean>> => ({
  toets: instelling.toets === 'altijd',
  'andere-vaststeller': !instelling.voorbereiderMagVaststellen,
  'alleen-voor-jezelf': !instelling.meldenNamensAnder,
});

/** R-078: bij een nieuwe gemeente legt het bestand elke controle vast, ook een die aan staat: zo zet een later bestand haar niet ongemerkt uit. */
function controleverschil(
  { controles: rijen }: Stand,
  bestand: Inrichtingsbestand,
  { vandaag, ookVanDeGemeente }: Uitgangspunt,
): Deel {
  const wijzigingen: Wijziging[] = [];
  const vanDeGemeente: Afwijking[] = [];
  let ongewijzigd = 0;
  const gewenst = controlesUit(bestand.instelling);
  for (const controle of CONTROLES) {
    const vastgelegd = laatsteControlenummer(rijen, controle) > 0;
    const nu = staatAan(rijen, controle, vandaag);
    const aan = gewenst[controle];
    if (vastgelegd && nu === aan) ongewijzigd += 1;
    else if (!vastgelegd || ookVanDeGemeente) {
      wijzigingen.push(toevoegen('controle', controle, { controle, geldt_van: vandaag, aan }));
    } else vanDeGemeente.push({ tabel: 'controle', object: controle, nu: { aan: nu }, bestand: { aan } });
  }
  return { wijzigingen, ongewijzigd, blijft: [], vanDeGemeente };
}

/** R-077: het bestand vult een signaalgrens alleen als de gemeente er nog nooit een instelde, en alleen als het iets anders is dan het vaste aantal. */
function signaalgrensverschil(
  { signaalgrenzen: rijen }: Stand,
  bestand: Inrichtingsbestand,
  { vandaag, ookVanDeGemeente }: Uitgangspunt,
): Deel {
  const wijzigingen: Wijziging[] = [];
  const blijft: { tabel: string; object: string }[] = [];
  const vanDeGemeente: Afwijking[] = [];
  let ongewijzigd = 0;
  for (const termijn of TERMIJNEN) {
    const gewenst = bestand.signaalgrenzen.find((g) => g.termijn === termijn);
    const ingesteld = laatsteNummer(rijen, termijn) > 0;
    const nu = grensOp(rijen, termijn, vandaag);
    if (gewenst === undefined) {
      if (ingesteld) blijft.push({ tabel: 'signaalgrens', object: termijn });
    } else if (gewenst.dagen === nu) ongewijzigd += 1;
    else if (!ingesteld || ookVanDeGemeente) {
      wijzigingen.push(toevoegen('signaalgrens', termijn, { termijn, geldt_van: vandaag, dagen: gewenst.dagen }));
    } else {
      vanDeGemeente.push({
        tabel: 'signaalgrens',
        object: termijn,
        nu: { dagen: nu },
        bestand: { dagen: gewenst.dagen },
      });
    }
  }
  return { wijzigingen, ongewijzigd, blijft, vanDeGemeente };
}

const beleidVan = ({ parameters }: Stand) => parameters.filter((p) => PARAMETERS[p.naam].niveau === 'gemeente');
const vultBeleid = (stand: Stand, { ookVanDeGemeente }: Uitgangspunt): boolean =>
  ookVanDeGemeente || beleidVan(stand).length === 0;

/** R-080: het bestand vult het beleid van een nieuwe gemeente. Staat er al beleid, dan wijzigt de gemeente dat met een voorstel, ook voor een later jaar. */
function beleidsverschil(stand: Stand, bestand: Inrichtingsbestand, uitgangspunt: Uitgangspunt): Deel {
  const gewenst = bestand.instelling.inkomen?.beleid ?? [];
  const eigen = beleidVan(stand);
  const anders = nieuweRijen(eigen, gewenst);
  const vult = vultBeleid(stand, uitgangspunt);
  const alsRij = (p: Parameterinvoer | undefined): Rij =>
    p === undefined ? {} : { waarde: p.waarde, geldt_van: p.geldtVan, geldt_tot_en_met: p.geldtTotEnMet, bron: p.bron };
  return {
    wijzigingen: vult ? anders.map(parametertoevoeging) : [],
    ongewijzigd: gewenst.length - anders.length,
    blijft: blijftGelden(eigen, gewenst).map((p) => ({ tabel: 'parameter', object: `${p.naam}/${p.geldtVan}` })),
    vanDeGemeente: vult
      ? []
      : anders.map((p) => ({
          tabel: 'parameter',
          object: `${p.naam}/${p.geldtVan}`,
          nu: alsRij(laatsteOver(eigen, p)),
          bestand: alsRij(p),
        })),
  };
}

/** Wat er zou veranderen als dit bestand wordt uitgevoerd. */
export function vergelijk(stand: Stand, bestand: Inrichtingsbestand, uitgangspunt: Uitgangspunt): Verschil {
  const wijzigingen: Wijziging[] = [];
  const blijft: { tabel: string; object: string }[] = [];
  const vanDeGemeente: Afwijking[] = [];
  const fouten = botsingen(stand, bestand, uitgangspunt);
  let ongewijzigd = 0;
  const gewenst = rijenUit(bestand);
  for (const tabel of TABELLEN) {
    const deel = isProducttabel(tabel)
      ? productverschil(tabel, stand, gewenst[tabel], uitgangspunt)
      : { ...tabelverschil(tabel, stand, gewenst[tabel], uitgangspunt), fouten: [] };
    wijzigingen.push(...deel.wijzigingen);
    blijft.push(...deel.blijft);
    vanDeGemeente.push(...deel.vanDeGemeente);
    fouten.push(...deel.fouten);
    ongewijzigd += deel.ongewijzigd;
  }
  const verdeling = verdeelregelverschil(stand, bestand, uitgangspunt);
  wijzigingen.push(...verdeling.wijzigingen);
  blijft.push(...verdeling.blijft);
  vanDeGemeente.push(...verdeling.vanDeGemeente);
  ongewijzigd += verdeling.ongewijzigd;
  const overig = [
    wijkteamverschil(stand, bestand, uitgangspunt),
    beleidsverschil(stand, bestand, uitgangspunt),
    controleverschil(stand, bestand, uitgangspunt),
    signaalgrensverschil(stand, bestand, uitgangspunt),
    ondertekeningsverschil(stand, bestand, uitgangspunt),
  ];
  return {
    wijzigingen: [...wijzigingen, ...overig.flatMap((d) => d.wijzigingen)],
    ongewijzigd: overig.reduce((som, d) => som + d.ongewijzigd, ongewijzigd),
    blijft: [...blijft, ...overig.flatMap((d) => d.blijft)],
    vanDeGemeente: [...vanDeGemeente, ...overig.flatMap((d) => d.vanDeGemeente)],
    fouten,
  };
}

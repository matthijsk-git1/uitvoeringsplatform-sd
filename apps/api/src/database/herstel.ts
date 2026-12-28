import { type Kysely, sql, type Transaction } from 'kysely';
import { Migrator, type MigrationProvider } from 'kysely/migration';
import { verwijderZaakMetPersonen } from '../archief/adapters/database/vernietig-opslag.js';
import type { VernietigendDomein } from '../archief/domain/vernietigen.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { verwijderDossierMetPersoon } from '../inkomen/adapters/database/vernietig-opslag.js';
import { VOORKEUR_OPNIEUW_INSTELLEN } from '../wmo-melding/domain/bericht.js';
import type { Doel } from '../autorisatie/domain/doel.js';
import { opdrachtenUit } from './back-up-sql.js';
import { bewaarBetalingen, type BetalingenUitkomst, zetBetalingenTerug } from './herstel-betalingen.js';
import {
  type BewaardeTabel,
  DOEL_HERSTEL,
  HerstelGeweigerd,
  INTERN_ID,
  kolommenVan,
  magGetoond,
  zetTerug,
} from './herstel-gedeeld.js';
import { neemRegisterOver, type Registergebruik, type RegisterOpties } from './herstel-register.js';
import {
  bewaarToegang,
  BlokkadeNietTerug,
  legRaadplegingVast,
  type ToegangOpties,
  type ToegangUitkomst,
  vergelijkMetBackUp,
  zetToegangTerug,
} from './herstel-toegang.js';

export { HerstelGeweigerd, magGetoond };

// Herstel uit een back-up, ook van vóór de laatste migratie (ADR-0021, aanvulling 2026-11-14; LES-0014, variant B).
// Alles in één transactie, als beheerrol (ADR-0012): faalt een stap, ook een migratie, dan verandert er niets.
// De audittrail groeit alleen (security.md, LES-0009): de auditregels van na de back-up komen terug, en het herstel
// krijgt zelf een auditregel.
// Wie na de back-up de voorkeur voor de kennisgeving veranderde, krijgt een bericht in het portaal en een markering:
// geen e-mail tot die persoon de voorkeur opnieuw instelt (ADR-0031, aanvulling 2026-11-14; KG9). Het herstel toont hun
// persoons-ID; dat is een raadpleging, met een auditregel per getoonde persoon (besluit B8, LES-0009).
// Het herstel leest de tabel persoon, zoals de migraties: het zet de hele database terug, ook de tabellen van
// personen (ADR-0025, aanvulling 2026-12-04; besluit B7).
// Vernietigd blijft vernietigd (R-036, ST7; ADR-0041, optie 5A): de oordelen, de verklaringen van vernietiging en de
// lijst van objecten die nog weg moeten, blijven zoals ze vóór het herstel waren, en elke zaak met een verklaring die
// de back-up terugbracht, gaat in dezelfde transactie opnieuw weg, met een auditregel per zaak. Dat geldt ook voor een dossier
// bijzondere bijstand (R-073 van inkomen), met zijn betaling. Kent de database de back-up
// niet, omdat ze leeg of opnieuw begonnen is, dan komen de verklaringen uit het vernietigingsregister (AUD-038): zie
// herstel-register.ts.
// Niemand krijgt meer toegang dan vlak ervoor (AUD-005): zie herstel-toegang.ts.
// Geen betaling gaat twee keer weg (R-069 van inkomen; ADR-0049): het betaaljournaal blijft, en het betalen staat stil: zie herstel-betalingen.ts.

/** Een migratie faalde binnen het herstel; de transactie gaat terug. */
export class MigratieMislukt extends Error {
  override name = 'MigratieMislukt';
  constructor(
    readonly migratie: string,
    readonly oorzaak: unknown,
  ) {
    super(`migratie ${migratie} mislukt`);
  }
}

/**
 * Wachtte het herstel te lang op een lock (SQLSTATE 55P03, lock_timeout)? Ook als oorzaak van een migratie die
 * faalde. Dan is er niets veranderd en kan het later opnieuw.
 */
export function databaseBezet(fout: unknown): boolean {
  const kern = fout instanceof MigratieMislukt ? fout.oorzaak : fout;
  return typeof kern === 'object' && kern !== null && 'code' in kern && kern.code === '55P03';
}

export interface HerstelUitkomst {
  /** De laatste migratie in de back-up, of null als de back-up geen migraties had. */
  standBackUp: string | null;
  /** De migraties die het herstel na het terugzetten draaide. */
  uitgevoerd: string[];
  /** De laatste migratie na het herstel. */
  stand: string | null;
  /** Auditregels van na de back-up, teruggezet. */
  bewaard: number;
  /** Auditregels met hetzelfde ID maar een andere inhoud dan in de back-up; nu staat de versie uit de back-up. */
  afwijkend: number;
  /**
   * Auditregels van een database die de back-up niet kent, met een ID dat ook in de back-up voorkomt: beide regels
   * blijven, en de regel van deze database kreeg een nieuw ID (AUD-038).
   */
  hernummerd: number;
  /** Of het herstel het vernietigingsregister nodig had, en of dat volledig was (AUD-038). */
  register: Registergebruik;
  /**
   * Personen die na de back-up hun voorkeur voor de kennisgeving veranderden (ADR-0031, KG9); alleen het ID. Per
   * getoond ID een auditregel `raadplegen` (besluit B8).
   */
  voorkeuren: string[];
  /** Van hen: met een bericht en een markering; geen e-mail tot ze de voorkeur opnieuw instellen. */
  opnieuwInstellen: number;
  /** Van hen: overgeslagen, omdat de persoon pas na de back-up ontstond en nu niet meer bestaat. */
  zonderPersoon: number;
  /**
   * Reeksen die na de back-up al verder waren en dat blijven (ADR-0038, aanvulling C7): een toewijzingsnummer of een
   * berichtidentificatie die al naar de aanbieder ging, wordt niet opnieuw uitgegeven.
   */
  reeksenVerder: string[];
  /** Oordelen en verklaringen van vernietiging van na de back-up, teruggezet (ADR-0041, optie 5A). */
  oordelenBewaard: number;
  verklaringenBewaard: number;
  /** Zaken met een verklaring die de back-up terugbracht en die het herstel opnieuw vernietigde; alleen het ID. */
  opnieuwVernietigd: string[];
  /** Wat er met de toegang gebeurde: blokkades, toewijzingen en lidmaatschappen (AUD-005). */
  toegang: ToegangUitkomst;
  /** Wat er met het betalen gebeurde (ADR-0049). */
  betalingen: BetalingenUitkomst;
}

/** De auditregel per zaak die het herstel opnieuw vernietigt [P]. */
export const HANDELING_OPNIEUW_VERNIETIGEN = 'opnieuw vernietigen na herstel';
/** Wat de auditregel van het herstel over het vernietigingsregister zegt (AUD-038). */
const HANDELING_REGISTER: Readonly<Record<Registergebruik, string>> = {
  'niet nodig': '',
  volledig: ', met het vernietigingsregister',
  'niet volledig': ', zonder volledig vernietigingsregister',
};
/** Per domein: wat er opnieuw weggaat, en het objecttype en het doel van die regel (R-005: de beheerrol; ADR-0041, optie 2A en aanvulling 2026-12-27). */
const OPNIEUW_VERNIETIGEN = [
  {
    domein: 'wmo',
    objecttype: 'melding',
    doel: 'bewaartermijn bewaken',
    terug: sql<{ zaak: string }>`select v.zaak from public.vernietigingsverklaring v
      where v.domein = 'wmo' and exists (select 1 from public.melding m where m.id = v.zaak) order by v.zaak`,
    verwijder: verwijderZaakMetPersonen,
  },
  {
    domein: 'inkomen',
    objecttype: 'inkomensaanvraag',
    doel: 'bewaartermijn inkomen bewaken',
    terug: sql<{ zaak: string }>`select v.zaak from public.vernietigingsverklaring v
      where v.domein = 'inkomen' and exists (select 1 from public.inkomensaanvraag a where a.id = v.zaak) order by v.zaak`,
    verwijder: verwijderDossierMetPersoon,
  },
] as const satisfies readonly {
  readonly domein: VernietigendDomein;
  readonly objecttype: string;
  readonly doel: Doel;
  readonly terug: unknown;
  readonly verwijder: unknown;
}[];

/**
 * Reeksen waarvan een waarde het platform verlaat (R-031, R-033: het toewijzingsnummer en de identificatie van een
 * bericht aan de aanbieder; voor Jeugd R-044 en R-045; en het zaaknummer dat de inwoner kent, R-051). Het herstel zet ze nooit terug
 * onder de stand van vóór het herstel.
 */
export const REEKSEN_DIE_NIET_TERUG_GAAN = [
  'toewijzingsnummer_reeks',
  'berichtidentificatie_reeks',
  'jeugdtoewijzingsnummer_reeks',
  'jeugdberichtidentificatie_reeks',
  'zaaknummer_reeks',
  'inkomensbesluitkenmerk_reeks',
] as const;

/** De volgende waarde die de reeks zou geven, of null als ze niet bestaat. Verbruikt geen nummer. */
async function volgendeVan(trx: Transaction<unknown>, reeks: string): Promise<bigint | null> {
  if (!(await bestaat(trx, `public.${reeks}`))) return null;
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- de naam komt uit de vaste lijst REEKSEN_DIE_NIET_TERUG_GAAN, als identifier gequote
  const naam = sql.id('public', reeks);
  const { rows } = await sql<{ volgende: string }>`
    select (case when is_called then last_value + 1 else last_value end)::text as volgende
    from ${naam}`.execute(trx);
  return BigInt(rows[0]?.volgende ?? '1');
}

// Het schema public als regels: eigenaar, grants en commentaar van het schema, en van elke relatie,
// kolom, constraint, index, trigger, functie, view, sequence en policy. Kolommen op volgorde, zonder attnum (een
// weggegooide kolom laat een gat dat een teruggezette tabel niet heeft). Grants gesorteerd.
const SCHEMA = sql<{ regel: string }>`
  with regels(regel) as (
    select 'schema ' || pg_get_userbyid(n.nspowner) || ' '
        || coalesce((select string_agg(a::text, ',' order by a::text) from unnest(n.nspacl) a), '') || ' '
        || coalesce(obj_description(n.oid, 'pg_namespace'), '')
      from pg_namespace n where n.nspname = 'public'
    union all
    select 'relatie ' || c.relname || ' ' || c.relkind::text || ' ' || pg_get_userbyid(c.relowner) || ' '
        || coalesce((select string_agg(a::text, ',' order by a::text) from unnest(c.relacl) a), '') || ' '
        || coalesce(obj_description(c.oid, 'pg_class'), '')
      from pg_class c where c.relnamespace = 'public'::regnamespace
    union all
    select 'kolom ' || c.relname || ' ' || lpad((row_number() over (partition by c.oid order by a.attnum))::text, 4, '0')
        || ' ' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod) || ' ' || a.attnotnull::text || ' '
        || coalesce(pg_get_expr(d.adbin, d.adrelid), '') || ' ' || a.attidentity::text || a.attgenerated::text || ' '
        || coalesce((select string_agg(x::text, ',' order by x::text) from unnest(a.attacl) x), '') || ' '
        || coalesce(col_description(c.oid, a.attnum), '')
      from pg_attribute a join pg_class c on c.oid = a.attrelid
        left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where c.relnamespace = 'public'::regnamespace and a.attnum > 0 and not a.attisdropped
    union all
    select 'constraint ' || coalesce(c.relname, '') || ' ' || k.conname || ' ' || pg_get_constraintdef(k.oid)
      from pg_constraint k left join pg_class c on c.oid = k.conrelid
      where k.connamespace = 'public'::regnamespace
    union all
    select 'index ' || pg_get_indexdef(i.indexrelid)
      from pg_index i join pg_class c on c.oid = i.indexrelid where c.relnamespace = 'public'::regnamespace
    union all
    select 'trigger ' || pg_get_triggerdef(t.oid)
      from pg_trigger t join pg_class c on c.oid = t.tgrelid
      where c.relnamespace = 'public'::regnamespace and not t.tgisinternal
    union all
    select 'functie ' || pg_get_functiondef(p.oid) || ' '
        || coalesce((select string_agg(a::text, ',' order by a::text) from unnest(p.proacl) a), '')
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p')
    union all
    select 'view ' || c.relname || ' ' || pg_get_viewdef(c.oid)
      from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
    union all
    select 'sequence ' || c.relname || ' ' || format_type(s.seqtypid, null) || ' ' || s.seqstart || ' '
        || s.seqincrement || ' ' || s.seqmin || ' ' || s.seqmax || ' ' || s.seqcache || ' ' || s.seqcycle::text
      from pg_sequence s join pg_class c on c.oid = s.seqrelid where c.relnamespace = 'public'::regnamespace
    union all
    select 'type ' || t.typname || ' ' || t.typtype::text || ' '
        || coalesce((select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_enum e
          where e.enumtypid = t.oid), '')
      from pg_type t where t.typnamespace = 'public'::regnamespace and t.typtype in ('e', 'd')
    union all
    select 'policy ' || c.relname || ' ' || p.polname || ' ' || p.polcmd::text || ' ' || p.polpermissive::text || ' '
        || coalesce(pg_get_expr(p.polqual, p.polrelid), '') || ' ' || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')
      from pg_policy p join pg_class c on c.oid = p.polrelid where c.relnamespace = 'public'::regnamespace
  )
  select regel from regels order by regel`;

// Een stuk van een regel: tekst, iets letterlijks (tussen quotes), AND of OR, of een groep tussen haakjes.
type Stuk =
  | { soort: 'tekst'; tekst: string }
  | { soort: 'letterlijk'; tekst: string }
  | { soort: 'operator'; tekst: 'AND' | 'OR' }
  | { soort: 'groep'; stukken: Stuk[] };

// Het einde van iets tussen quotes vanaf positie i (de quote zelf), of -1 als het niet sluit. Een dubbele quote
// binnen de quotes telt als één teken. Na E' is een backslash een escape. $tag$ ... $tag$ is een dollar-quote.
function eindVanLetterlijk(regel: string, i: number): number {
  const teken = regel[i];
  if (teken === '$') {
    const tag = /^\$[A-Za-z_0-9]*\$/.exec(regel.slice(i))?.[0];
    if (tag === undefined) return -1;
    const slot = regel.indexOf(tag, i + tag.length);
    return slot === -1 ? -1 : slot + tag.length - 1;
  }
  const escape = teken === "'" && /[Ee]/.test(regel[i - 1] ?? '') && !/[A-Za-z0-9_]/.test(regel[i - 2] ?? '');
  for (let j = i + 1; j < regel.length; j++) {
    if (escape && regel[j] === '\\') j++;
    else if (regel[j] === teken) {
      if (regel[j + 1] !== teken) return j;
      j++;
    }
  }
  return -1;
}

// Splitst tekst buiten quotes op AND en OR als los woord.
function metOperatoren(tekst: string): Stuk[] {
  const stukken: Stuk[] = [];
  let vanaf = 0;
  for (const m of tekst.matchAll(/\b(AND|OR)\b/g)) {
    if (m.index > vanaf) stukken.push({ soort: 'tekst', tekst: tekst.slice(vanaf, m.index) });
    stukken.push({ soort: 'operator', tekst: m[1] as 'AND' | 'OR' });
    vanaf = m.index + m[0].length;
  }
  if (vanaf < tekst.length) stukken.push({ soort: 'tekst', tekst: tekst.slice(vanaf) });
  return stukken;
}

// De regel als boom van groepen; null als haakjes of quotes niet sluiten.
function ontleed(regel: string): Stuk[] | null {
  const stapel: Stuk[][] = [[]];
  let tekst = '';
  const bovenste = (): Stuk[] => stapel[stapel.length - 1] ?? [];
  const tekstKlaar = (): void => {
    if (tekst !== '') bovenste().push(...metOperatoren(tekst));
    tekst = '';
  };
  for (let i = 0; i < regel.length; i++) {
    const teken = regel[i] ?? '';
    if (teken === "'" || teken === '"' || (teken === '$' && /^\$[A-Za-z_0-9]*\$/.test(regel.slice(i)))) {
      const eind = eindVanLetterlijk(regel, i);
      if (eind === -1) return null;
      tekstKlaar();
      bovenste().push({ soort: 'letterlijk', tekst: regel.slice(i, eind + 1) });
      i = eind;
    } else if (teken === '(') {
      tekstKlaar();
      stapel.push([]);
    } else if (teken === ')') {
      tekstKlaar();
      const groep = stapel.pop();
      if (groep === undefined || stapel.length === 0) return null;
      bovenste().push({ soort: 'groep', stukken: groep });
    } else tekst += teken;
  }
  tekstKlaar();
  return stapel.length === 1 ? bovenste() : null;
}

// De operator van een groep als die er maar één heeft (bijvoorbeeld alleen AND), anders null.
function enigeOperator(stukken: Stuk[]): 'AND' | 'OR' | null {
  const operatoren = new Set(stukken.flatMap((s) => (s.soort === 'operator' ? [s.tekst] : [])));
  return operatoren.size === 1 ? ([...operatoren][0] ?? null) : null;
}

// Van binnen naar buiten: een deel van een groep met alleen operator X, dat zelf een groep is met alleen X, verliest
// zijn haakjes. Een deel is wat tussen twee operatoren staat; alleen witruimte eromheen mag.
function plat(stukken: Stuk[], inGroep: boolean): Stuk[] {
  const binnen = stukken.map((s) =>
    s.soort === 'groep' ? { soort: 'groep' as const, stukken: plat(s.stukken, true) } : s,
  );
  const operator = inGroep ? enigeOperator(binnen) : null;
  if (operator === null) return binnen;
  const delen: Stuk[][] = [[]];
  for (const s of binnen) {
    if (s.soort === 'operator') delen.push([s], []);
    else delen[delen.length - 1]?.push(s);
  }
  return delen.flatMap((deel) => {
    const kern = deel.filter((s) => !(s.soort === 'tekst' && s.tekst.trim() === ''));
    const enige = kern.length === 1 ? kern[0] : undefined;
    if (enige?.soort !== 'groep' || enigeOperator(enige.stukken) !== operator) return deel;
    return deel.flatMap((s) => (s === enige ? enige.stukken : [s]));
  });
}

function alsTekst(stukken: Stuk[]): string {
  return stukken.map((s) => (s.soort === 'groep' ? `(${alsTekst(s.stukken)})` : s.tekst)).join('');
}

/**
 * Een regel van het schema met geneste AND (of OR) platgeslagen. Postgres schrijft `a and b and c` uit een migratie
 * soms als `((a AND b) AND c)`, en na een back-up en herstel als `(a AND b AND c)`. Dat is dezelfde check. Alleen
 * haakjes om een deel met dezelfde operator als de groep eromheen vallen weg; de rest blijft letterlijk. Zo blijft
 * `((a OR b) AND c)` anders dan `(a OR (b AND c))`, en `varchar(254)` anders dan `varchar(255)`. Tekst tussen quotes
 * telt niet mee. Kloppen de haakjes of quotes niet, dan blijft de regel zoals hij is.
 */
export function platteGroepering(regel: string): string {
  const stukken = ontleed(regel);
  return stukken === null ? regel : alsTekst(plat(stukken, false));
}

/** Het schema als regels, met geneste AND en OR platgeslagen, en gesorteerd. Alleen namen en definities, geen gegevens. */
async function schema(trx: Transaction<unknown>): Promise<string[]> {
  const { rows } = await SCHEMA.execute(trx);
  return rows.map((r) => platteGroepering(r.regel)).sort();
}

/** De eerste regels die maar in één van de twee standen staan, ingekort; voor de melding als het schema afwijkt. */
export function verschilInSchema(voor: string[], na: string[], hoogstens = 3): string[] {
  const inVoor = new Set(voor);
  const inNa = new Set(na);
  return [
    ...voor.filter((r) => !inNa.has(r)).map((r) => `weg: ${r}`),
    ...na.filter((r) => !inVoor.has(r)).map((r) => `erbij: ${r}`),
  ]
    .slice(0, hoogstens)
    .map((r) => (r.length > 200 ? `${r.slice(0, 200)}...` : r));
}

async function stand(trx: Transaction<unknown>): Promise<string[]> {
  const { rows } = await sql<{ name: string }>`select name from public.kysely_migration order by name`.execute(trx);
  return rows.map((r) => r.name);
}

async function bestaat(trx: Transaction<unknown>, relatie: string): Promise<boolean> {
  const { rows } = await sql<{ bestaat: boolean }>`select to_regclass(${relatie}) is not null as bestaat`.execute(trx);
  return rows[0]?.bestaat === true;
}

/** Statements die postgres zelf maakt (format met %I en %L), om het schema public met dezelfde eigenaar, grants en
 * hetzelfde commentaar opnieuw te maken. */
async function schemaOpnieuw(trx: Transaction<unknown>): Promise<string[]> {
  const { rows } = await sql<{ statement: string }>`
    select format('create schema public authorization %I', pg_get_userbyid(n.nspowner)) as statement, 0 as volgorde
      from pg_namespace n where n.nspname = 'public'
    union all
    select format('grant %s on schema public to %s', g.privilege_type,
        case when g.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(g.grantee)) end), 1
      from pg_namespace n, aclexplode(n.nspacl) g
      where n.nspname = 'public' and g.grantee <> n.nspowner
    union all
    select format('comment on schema public is %L', obj_description(n.oid, 'pg_namespace')), 2
      from pg_namespace n where n.nspname = 'public' and obj_description(n.oid, 'pg_namespace') is not null
    order by volgorde, statement`.execute(trx);
  return rows.map((r) => r.statement);
}

const kolommenVanAudit = (trx: Transaction<unknown>): Promise<string[]> => kolommenVan(trx, 'public.audit');

/** De tabellen die de vernietiging overleven, met de kolom waarop een rij herkend wordt (migratie 0038). */
const VERNIETIGING_BEWAREN = [
  { tabel: 'vernietigingsoordeel', bewaard: 'oordeel_bewaard', sleutel: ['volgnummer'] },
  { tabel: 'inkomensvernietigingsoordeel', bewaard: 'inkomensoordeel_bewaard', sleutel: ['volgnummer'] },
  { tabel: 'vernietigingsverklaring', bewaard: 'verklaring_bewaard', sleutel: ['zaak'] },
] as const satisfies readonly BewaardeTabel[];

export interface HerstelOpties extends ToegangOpties, RegisterOpties {
  gemeente: GemeenteId;
  /** De naam van het bestand van de back-up, voor de auditregel; alleen letters, cijfers, punt, - en _. */
  naam: string;
  /** De SQL van `pg_restore -f`, in stukken zoals hij binnenkomt. `opdrachtenUit` controleert hem onderweg. */
  sqlBackUp: AsyncIterable<Uint8Array | string>;
  /** De migraties; in productie dezelfde als `migreer`. Een test geeft een provider met een migratie die faalt. */
  provider: MigrationProvider;
}

/**
 * Zet een back-up terug in de database van `db` en migreert daarna, in één transactie, als beheerrol. `db` moet
 * verbonden zijn met `gemeente_<gemeente>`: de migraties leiden de app-rol af uit `current_database()`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- de Migrator van Kysely werkt op Kysely<any> (https://kysely.dev/docs/migrations)
export async function herstel(db: Kysely<any>, opties: HerstelOpties): Promise<HerstelUitkomst> {
  if (!INTERN_ID.test(opties.naam))
    throw new HerstelGeweigerd('bestandsnaam alleen met letters, cijfers, punt, - en _');
  const alle = Object.keys(await opties.provider.getMigrations()).sort();
  // De eerste opdracht al hier: de transactie, en dus het slot op de audit, wacht zo niet tot de back-up binnenkomt.
  const opdrachten = opdrachtenUit(opties.sqlBackUp, opties.gemeente);
  const eerste = await opdrachten.next();

  try {
    return await db.transaction().execute((trx) => herstelIn(trx, opties, eerste.value ?? '', opdrachten, alle));
  } catch (fout) {
    // De melding noemt de aanvragen, dus elk van hen krijgt een auditregel (B8). De transactie van het herstel is terug;
    // daarom een eigen.
    if (fout instanceof BlokkadeNietTerug) {
      await db
        .transaction()
        .execute((trx) => legRaadplegingVast(trx, opties.gemeente, 'jeugdaanvraag', fout.aanvragen));
    }
    throw fout;
  } finally {
    await opdrachten.return();
  }
}

async function herstelIn(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- zoals bij herstel hierboven: de Migrator werkt op Kysely<any>
  trx: Transaction<any>,
  opties: HerstelOpties,
  eersteOpdracht: string,
  opdrachten: AsyncIterable<string>,
  alle: readonly string[],
): Promise<HerstelUitkomst> {
  const { rows: database } = await sql<{ naam: string }>`select current_database() as naam`.execute(trx);
  if (database[0]?.naam !== `gemeente_${opties.gemeente}`) {
    throw new HerstelGeweigerd(`verbonden met een andere database dan gemeente_${opties.gemeente}`);
  }
  // 1. De audit op slot: een auditregel die de app nu schrijft, wacht tot het herstel klaar is (ADR-0021,
  // aanvulling 2026-11-13). Lezen kan nog.
  if (!(await bestaat(trx, 'public.audit')) || !(await bestaat(trx, 'public.kysely_migration'))) {
    throw new HerstelGeweigerd('de database heeft geen audit of migraties; eerst migreren');
  }
  await sql`lock table public.audit in exclusive mode`.execute(trx);

  // 2. Auditregels, stand en schema apart.
  const standVoor = await stand(trx);
  if (standVoor.join(',') !== alle.join(',')) {
    throw new HerstelGeweigerd('de database staat niet op de laatste migratie; eerst migreren');
  }
  const schemaVoor = await schema(trx);
  const reeksenVoor = new Map<string, bigint | null>();
  for (const reeks of REEKSEN_DIE_NIET_TERUG_GAAN) reeksenVoor.set(reeks, await volgendeVan(trx, reeks));
  await sql`create temp table audit_bewaard on commit drop as select * from public.audit`.execute(trx);
  // De vernietiging overleeft het herstel (ADR-0041, optie 5A). Wie een oordeel of een verklaring schrijft, schrijft
  // in dezelfde transactie een auditregel en wacht dus op de lock van stap 1: er gaat hier niets verloren.
  await sql`create temp table oordeel_bewaard on commit drop as select * from public.vernietigingsoordeel`.execute(trx);
  await sql`create temp table inkomensoordeel_bewaard on commit drop
    as select * from public.inkomensvernietigingsoordeel`.execute(trx);
  await sql`create temp table verklaring_bewaard on commit drop
    as select * from public.vernietigingsverklaring`.execute(trx);
  await sql`create temp table object_bewaard on commit drop as select * from public.te_vernietigen_object`.execute(trx);
  await bewaarToegang(trx);
  await bewaarBetalingen(trx);
  const opnieuw = await schemaOpnieuw(trx);

  // 3. Het schema public weg en opnieuw, met dezelfde eigenaar, grants en hetzelfde commentaar.
  await sql`drop schema public cascade`.execute(trx);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- de statements komen uit de catalogus van deze database (schemaOpnieuw), niet uit invoer
  for (const statement of opnieuw) await sql.raw(statement).execute(trx);

  // 4. De SQL van de back-up, zonder --clean, opdracht voor opdracht: in het geheugen staat er nooit meer dan één (AUD-006).
  // Klopt er iets niet, ook pas aan het eind, dan gaat de transactie terug. Alleen hier SQL als tekst: het is de back-up zelf.
  // pg_dump zet de triggers na de gegevens. Het terugzetten vuurt de trigger op team, teamlid en medewerker dus
  // niet af: geen geschiedenis en geen auditregel van het herstel zelf, en de geschiedenis staat zoals in de
  // back-up (ADR-0035, migratie 0026; getoetst in test-herstel-schema.sh, geval 6, en oefen-herstel.sh).
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- de SQL is de back-up zelf, van de beheerder via herstel.sh (ADR-0021); niet uit een verzoek
  await sql.raw(eersteOpdracht).execute(trx);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- zie hierboven: de rest van dezelfde back-up
  for await (const opdracht of opdrachten) await sql.raw(opdracht).execute(trx);
  // 5. De SQL van pg_restore zet search_path leeg; zonder reset vinden de migraties hun tabellen niet.
  await sql`reset search_path`.execute(trx);
  // 5b. Elke auditregel uit de back-up is van deze gemeente (#281). Vangt een back-up zonder grants, die
  // `opdrachtenUit` niet ziet. Nog in de transactie: er verandert niets.
  const { rows: andereGemeente } = await sql<{ aantal: string }>`
    select count(*) as aantal from public.audit where gemeente <> ${opties.gemeente}`.execute(trx);
  if (Number(andereGemeente[0]?.aantal ?? 0) > 0) {
    throw new HerstelGeweigerd('de back-up is van een andere gemeente: de audit noemt een andere gemeente');
  }
  const standBackUp = (await stand(trx)).at(-1) ?? null;

  // 6. De migraties die de back-up nog niet had. Met een Transaction neemt de Migrator geen eigen transactie.
  const { error, results } = await new Migrator({ db: trx, provider: opties.provider }).migrateToLatest();
  if (error !== undefined) {
    const mislukt = (results ?? []).find((r) => r.status === 'Error')?.migrationName ?? 'onbekend';
    throw new MigratieMislukt(mislukt, error);
  }
  const uitgevoerd = (results ?? []).filter((r) => r.status === 'Success').map((r) => r.migrationName);

  // 7. Stand en schema gelijk aan vóór het herstel.
  const standNa = await stand(trx);
  if (standNa.join(',') !== standVoor.join(',')) {
    throw new HerstelGeweigerd('de stand van de migraties na het herstel wijkt af van ervoor');
  }
  const verschil = verschilInSchema(schemaVoor, await schema(trx));
  if (verschil.length > 0) {
    throw new HerstelGeweigerd(`het schema na het herstel wijkt af van ervoor: ${verschil.join('; ')}`);
  }

  // 7b. Weet de database wat er na de back-up is ingetrokken? (AUD-005)
  const { opvolger } = await vergelijkMetBackUp(trx, opties);

  // 7c. Weet de database welke zaken na de back-up zijn vernietigd? Zo niet, dan het register erbij (AUD-038).
  const register = await neemRegisterOver(trx, opties.gemeente, opvolger, opties);

  // 7d. Het betaaljournaal terug, en het betalen stil (ADR-0049). Nog vóór stap 8: nu zegt de audit wat het laatste moment van de back-up is.
  const betalingen = await zetBetalingenTerug(trx, opvolger);

  // 8. De bewaarde auditregels terug, met een expliciete kolomlijst. In een opvolger van de back-up is een regel met hetzelfde
  // ID dezelfde regel: eerst tellen wat afwijkt; de back-up wint. In een andere database is het een andere gebeurtenis: die
  // regel krijgt een nieuw ID, na alle andere, en blijft (AUD-038).
  const namen = await kolommenVanAudit(trx);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- kolomnamen uit pg_attribute (kolommenVanAudit), als identifier gequote
  const kolommen = sql.join(namen.map((k) => sql.id(k)));
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- kolomnamen uit pg_attribute (kolommenVanAudit), als identifier gequote
  const bKolommen = sql.join(namen.map((k) => sql.id('b', k)));
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- kolomnamen uit pg_attribute (kolommenVanAudit), als identifier gequote
  const aKolommen = sql.join(namen.map((k) => sql.id('a', k)));
  const { rows: afwijkendeRegels } = await sql<{ aantal: string }>`
    select count(*) as aantal from pg_temp.audit_bewaard b join public.audit a on a.id = b.id
    where (${aKolommen}) is distinct from (${bKolommen})`.execute(trx);
  const andereInhoud = Number(afwijkendeRegels[0]?.aantal ?? 0);
  if (!opvolger && andereInhoud > 0) {
    await sql`
      with hoogste as (
        select greatest((select max(id) from public.audit), (select max(id) from pg_temp.audit_bewaard)) as id),
      dubbel as (
        select b.id, row_number() over (order by b.id) as volgorde
        from pg_temp.audit_bewaard b join public.audit a on a.id = b.id
        where (${aKolommen}) is distinct from (${bKolommen}))
      update pg_temp.audit_bewaard b set id = hoogste.id + dubbel.volgorde
      from hoogste, dubbel where dubbel.id = b.id`.execute(trx);
  }
  const { rows: voorkeuren } = await sql<{ persoon: string }>`
    select b.object_id as persoon from pg_temp.audit_bewaard b
    where b.handeling = 'kennisgeving instellen' and b.objecttype = 'kennisgeving'
      and not exists (select 1 from public.audit a where a.id = b.id)
    group by b.object_id order by min(b.id)`.execute(trx);
  const { rows: bewaard } = await sql<{ aantal: string }>`
    with terug as (
      insert into public.audit (${kolommen})
      select ${bKolommen} from pg_temp.audit_bewaard b
      where not exists (select 1 from public.audit a where a.id = b.id)
      returning 1)
    select count(*) as aantal from terug`.execute(trx);

  // 9. De teller verder laten tellen, en het herstel zelf in de audit, met de databaserol als actor. Het doel komt
  // uit de gesloten lijst (R-005, ADR-0035 BH7); de naam van de back-up en de stand staan in de handeling. Een
  // auditregel van vóór 2026-12-07 heeft ze nog in het doel (`herstel uit ...`); die blijft zoals hij is.
  await sql`select setval(pg_get_serial_sequence('public.audit', 'id'),
    (select coalesce(max(id), 1) from public.audit))`.execute(trx);
  // 9b. De reeksen waarvan een waarde naar buiten ging, gaan niet terug (ADR-0038, aanvulling C7): de toewijzing en
  // het bericht van na de back-up zijn weg, maar de aanbieder kreeg het nummer al.
  const reeksenVerder: string[] = [];
  for (const [reeks, voor] of reeksenVoor) {
    const na = await volgendeVan(trx, reeks);
    if (voor === null || na === null || na >= voor) continue;
    await sql`select setval(${`public.${reeks}`}::regclass, ${voor.toString()}::bigint, false)`.execute(trx);
    reeksenVerder.push(reeks);
  }
  // 9c. De oordelen en de verklaringen van na de back-up terug; ze groeien alleen, zoals de audit. Een verklaring
  // die de back-up ook heeft, krijgt het tijdstip "objecten verwijderd" van vóór het herstel: de objecten zijn weg,
  // ook al wist de back-up dat nog niet. De lijst van objecten die nog weg moeten, wordt die van vóór het herstel:
  // het herstel zet de objectopslag niet terug (ADR-0030).
  const [oordelen, inkomensoordelen, verklaringen] = VERNIETIGING_BEWAREN;
  const oordelenBewaard = (await zetTerug(trx, oordelen)) + (await zetTerug(trx, inkomensoordelen));
  await sql`select setval(pg_get_serial_sequence('public.vernietigingsoordeel', 'volgnummer'),
    (select coalesce(max(volgnummer), 1) from public.vernietigingsoordeel),
    (select count(*) > 0 from public.vernietigingsoordeel))`.execute(trx);
  await sql`select setval(pg_get_serial_sequence('public.inkomensvernietigingsoordeel', 'volgnummer'),
    (select coalesce(max(volgnummer), 1) from public.inkomensvernietigingsoordeel),
    (select count(*) > 0 from public.inkomensvernietigingsoordeel))`.execute(trx);
  const verklaringenBewaard = await zetTerug(trx, verklaringen);
  await sql`update public.vernietigingsverklaring v set objecten_verwijderd_op = b.objecten_verwijderd_op
    from pg_temp.verklaring_bewaard b
    where b.zaak = v.zaak and v.objecten_verwijderd_op is null and b.objecten_verwijderd_op is not null`.execute(trx);
  // Zonder volledig register weet niemand of een object uit de back-up al weg is: dan blijft het op de lijst, en vindt de
  // volgende run het of niet.
  if (register !== 'niet volledig') await sql`delete from public.te_vernietigen_object`.execute(trx);
  await sql`insert into public.te_vernietigen_object (zaak, objectsleutel)
    select zaak, objectsleutel from pg_temp.object_bewaard
    on conflict do nothing`.execute(trx);

  // 9d. Vernietigd blijft vernietigd: elke zaak met een verklaring die de back-up terugbracht, gaat opnieuw weg,
  // met de persoon waar daarna niets meer naar wijst, en met een auditregel per zaak. De auditregels van de zaak
  // zelf blijven (ST6).
  // Een dossier van Inkomen neemt ook de betaling mee die stap 7d terugzette. Eerst de Wmo: een persoon die alleen nog door
  // zo'n dossier bekend is, gaat met dat dossier weg.
  const opnieuwVernietigd: string[] = [];
  for (const { objecttype, doel, terug, verwijder } of OPNIEUW_VERNIETIGEN) {
    const { rows } = await terug.execute(trx);
    for (const { zaak } of rows) {
      await verwijder(trx, zaak);
      await sql`insert into public.audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
        values (${opties.gemeente}, current_user, 'beheer', ${HANDELING_OPNIEUW_VERNIETIGEN}, ${objecttype}, ${zaak},
          ${doel})`.execute(trx);
      opnieuwVernietigd.push(zaak);
    }
  }

  // 9e. Niemand meer toegang dan vlak ervoor (AUD-005).
  const toegang = await zetToegangTerug(trx, opties.gemeente, opvolger, opties);

  const laatste = standNa.at(-1) ?? null;
  const handeling =
    `herstel uit ${opties.naam}, stand ${standBackUp ?? 'geen'}` +
    (uitgevoerd.length > 0 ? `, daarna gemigreerd tot ${laatste}` : '') +
    HANDELING_REGISTER[register];
  const doel = DOEL_HERSTEL;
  await sql`insert into public.audit (gemeente, actor, handeling, objecttype, object_id, doel)
    values (${opties.gemeente}, current_user, ${handeling}, 'database', ${`gemeente_${opties.gemeente}`}, ${doel})`.execute(
    trx,
  );

  // 10. Per persoon van wie de voorkeur na de back-up veranderde: een bericht, een markering en een auditregel
  // (KG9). De markering wijst naar de laatste voorkeur van nu, dus die uit de back-up; een nieuwe voorkeur heft
  // hem op. Bestaat de persoon niet meer (pas na de back-up ontstaan), dan is er ook geen voorkeur en geen
  // bericht; die slaan we over. De auditregel per bericht: zo vindt een inwoner zijn eigen regel (ADR-0031).
  let opnieuwInstellen = 0;
  let zonderPersoon = 0;
  for (const { persoon } of voorkeuren) {
    const { rows } = await sql<{ bericht: string }>`
      with bestaat as (select id from public.persoon where id = ${persoon}),
      bericht as (
        insert into public.bericht (id, persoon, melding, soort, inhoud, toegankelijk_op)
        select 'B-HERSTEL-' || gen_random_uuid()::text, id, null, 'voorkeur opnieuw instellen',
          ${JSON.stringify(VOORKEUR_OPNIEUW_INSTELLEN)}::jsonb, now()
        from bestaat
        returning id, persoon)
      insert into public.kennisgeving_opnieuw_instellen (persoon, voorkeur, bericht, tijdstip)
      select b.persoon,
        (select v.id from public.kennisgevingvoorkeur v where v.persoon = b.persoon
          order by v.tijdstip desc, v.id desc limit 1),
        b.id, now()
      from bericht b
      returning bericht`.execute(trx);
    const bericht = rows[0]?.bericht;
    if (bericht === undefined) {
      zonderPersoon += 1;
      continue;
    }
    await sql`insert into public.audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
      values (${opties.gemeente}, current_user, 'beheer', 'voorkeur opnieuw instellen gevraagd', 'bericht',
        ${bericht}, ${doel})`.execute(trx);
    opnieuwInstellen += 1;
  }

  // 11. Per getoonde persoon een auditregel: het herstel toont het persoons-ID met "veranderde de voorkeur", en dat
  // is een raadpleging (besluit B8, LES-0009). Een ID dat niet getoond wordt (op een BSN lijkend), krijgt er geen.
  const getoond = voorkeuren.map((v) => v.persoon).filter(magGetoond);
  for (const persoon of getoond) {
    await sql`insert into public.audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
      values (${opties.gemeente}, current_user, 'beheer', 'raadplegen', 'kennisgeving', ${persoon}, ${doel})`.execute(
      trx,
    );
  }

  return {
    standBackUp,
    uitgevoerd,
    stand: laatste,
    bewaard: Number(bewaard[0]?.aantal ?? 0),
    afwijkend: opvolger ? andereInhoud : 0,
    hernummerd: opvolger ? 0 : andereInhoud,
    register,
    voorkeuren: voorkeuren.map((v) => (magGetoond(v.persoon) ? v.persoon : '(ID niet getoond)')),
    opnieuwInstellen,
    zonderPersoon,
    reeksenVerder,
    oordelenBewaard,
    verklaringenBewaard,
    opnieuwVernietigd,
    toegang,
    betalingen,
  };
}

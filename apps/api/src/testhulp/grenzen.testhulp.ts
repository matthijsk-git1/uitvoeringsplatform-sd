import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';

// Wat een bestand importeert en welke tabellen het noemt, voor de grenstests (ADR-0042, AUD-052). Met de parser van TypeScript en
// niet met een reguliere expressie op het hele bestand: zo telt alles in een sql-template mee en commentaar niet.

export interface Bestand {
  /** Het pad vanaf `src`, met `/`. */
  readonly pad: string;
  readonly tekst: string;
}

/** Alle TypeScript onder deze map, met het pad vanaf `src`. */
export const lees = (src: string, map = src): Bestand[] =>
  readdirSync(map, { withFileTypes: true }).flatMap((e) => {
    const pad = join(map, e.name);
    if (e.isDirectory()) return lees(src, pad);
    return e.name.endsWith('.ts')
      ? [{ pad: relative(src, pad).replaceAll('\\', '/'), tekst: readFileSync(pad, 'utf8') }]
      : [];
  });

export interface Verwijzingen {
  /** Zoals ze er staan: `./x.js`, `kysely`. */
  readonly modules: readonly string[];
  readonly tabellen: readonly string[];
  /** Van die tabellen: waar het bestand een rij in toevoegt, wijzigt of weghaalt. */
  readonly geschreven: readonly string[];
}

const KYSELY_MET_TABEL =
  /^(selectFrom|insertInto|replaceInto|updateTable|deleteFrom|mergeInto|using|\w+Join(Lateral)?)$/;
const KYSELY_SCHRIJFT = /^(insertInto|replaceInto|updateTable|deleteFrom|mergeInto)$/;
const SQL_MET_NAAM = ['table', 'id', 'ref'];

/** `melding`, `public.melding`, `"melding" as m`, of bij `sql.ref` ook `melding.id`. */
const naamUit = (tekst: string) => /^"?(?:public"?\.)?"?(\w+)/.exec(tekst.trim())?.[1] ?? '';

/**
 * De tabellen in een stuk SQL: elk los woord dat een tabel is, dus ook na een komma. Een kolom die net zo heet, telt niet: met een
 * alias ervoor (`b.aanvraag`), in de kolommen van een insert, na `returning`, of vlak voor een vergelijking. Los in een `select` telt hij wel:
 * zet er dan de alias voor. De kolommen van een recordset (`as p(voorziening text, van date)`) tellen ook niet.
 */
function tabellenInSql(sql: string, alleTabellen: readonly string[]): string[] {
  const zonderInhoud = sql
    .replaceAll(/--.*$/gm, ' ')
    .replaceAll(/'[^']*'/g, ' ')
    .replaceAll(/\breturning\s+[\w\s,]+/gi, ' ')
    .replaceAll(
      /\b\w+\s*\(\s*\w+\s+(?:text|date|uuid|integer|bigint|numeric|boolean|jsonb|timestamptz)\b[^)]*\)/gi,
      ' ',
    )
    .replaceAll(/(\binto\s+"?(?:public"?\.)?"?\w+"?\s*)\([^)]*\)/gi, '$1');
  return [...zonderInhoud.matchAll(/(?<![\w.])"?(?:public"?\.)?"?(\w+)"?(?!\s*(?:=|<|>|!=|\bis\b|\bin\b))(?![\w])/gi)]
    .map((m) => m[1] ?? '')
    .filter((naam) => alleTabellen.includes(naam));
}

/** De tabellen waar een stuk SQL in schrijft. `for update of` en `do update set` zijn geen schrijven in een andere tabel. */
const geschrevenInSql = (sql: string, alleTabellen: readonly string[]): string[] =>
  [
    ...sql
      .replaceAll(/--.*$/gm, ' ')
      .replaceAll(/'[^']*'/g, ' ')
      .matchAll(
        /\b(?:insert\s+into|merge\s+into|update|delete\s+from|truncate(?:\s+table)?)\s+(?:only\s+)?(?:"?public"?\.)?"?(\w+)/gi,
      ),
  ]
    .map((m) => m[1] ?? '')
    .filter((naam) => alleTabellen.includes(naam));

/** Elk bestand één keer ontleden: de grenstests lezen dezelfde bestanden meer keren. */
const ontleed = new WeakMap<Bestand, ts.SourceFile>();
function bronVan(bestand: Bestand): ts.SourceFile {
  const bron = ontleed.get(bestand) ?? ts.createSourceFile(bestand.pad, bestand.tekst, ts.ScriptTarget.Latest, true);
  ontleed.set(bestand, bron);
  return bron;
}

/** Leest een bestand. `alleTabellen`: de namen uit het schema. */
export function verwijzingen(bestand: Bestand, alleTabellen: readonly string[]): Verwijzingen {
  const modules = new Set<string>();
  const tabellen = new Set<string>();
  const geschreven = new Set<string>();
  const noemt = (naam: string) => alleTabellen.includes(naam) && tabellen.add(naam);
  const noemtInSql = (sql: string) => {
    tabellenInSql(sql, alleTabellen).forEach((naam) => tabellen.add(naam));
    geschrevenInSql(sql, alleTabellen).forEach((naam) => geschreven.add(naam));
  };

  const strings = (knoop: ts.Node | undefined): string[] => {
    if (knoop === undefined) return [];
    if (ts.isStringLiteralLike(knoop)) return [knoop.text];
    if (ts.isTemplateExpression(knoop)) return [sqlVan(knoop)];
    return ts.isArrayLiteralExpression(knoop) ? knoop.elements.flatMap(strings) : [];
  };
  /** De vaste tekst van een template; op de plek van een waarde een vraagteken, en van `sql.table('x')` de naam. */
  const sqlVan = (template: ts.TemplateLiteral): string =>
    ts.isTemplateExpression(template)
      ? template.head.text + template.templateSpans.map((s) => ` ${tabelIn(s.expression)} ${s.literal.text}`).join('')
      : template.text;
  const tabelIn = (waarde: ts.Expression): string =>
    ts.isCallExpression(waarde) && waarde.expression.getText() === 'sql.table'
      ? naamUit(strings(waarde.arguments[0])[0] ?? '') || '?'
      : '?';

  const bezoek = (knoop: ts.Node): void => {
    if ((ts.isImportDeclaration(knoop) || ts.isExportDeclaration(knoop)) && knoop.moduleSpecifier !== undefined) {
      strings(knoop.moduleSpecifier).forEach((m) => modules.add(m));
    } else if (ts.isImportTypeNode(knoop) && ts.isLiteralTypeNode(knoop.argument)) {
      strings(knoop.argument.literal).forEach((m) => modules.add(m));
    } else if (ts.isTaggedTemplateExpression(knoop) && knoop.tag.getText() === 'sql') {
      noemtInSql(sqlVan(knoop.template));
    } else if (ts.isCallExpression(knoop)) {
      const eerste = strings(knoop.arguments[0]);
      const wat = knoop.expression;
      if (wat.kind === ts.SyntaxKind.ImportKeyword) eerste.forEach((m) => modules.add(m));
      if (ts.isPropertyAccessExpression(wat)) {
        const naam = wat.name.text;
        const van = wat.expression.getText();
        if (van === 'vi' && /mock$/i.test(naam)) eerste.forEach((m) => modules.add(m));
        else if (van === 'sql' && naam === 'raw') eerste.forEach(noemtInSql);
        else if (van === 'sql' && SQL_MET_NAAM.includes(naam)) eerste.forEach((t) => noemt(naamUit(t)));
        else if (KYSELY_MET_TABEL.test(naam)) {
          const namen = eerste.map(naamUit).filter(noemt);
          if (KYSELY_SCHRIJFT.test(naam)) namen.forEach((t) => geschreven.add(t));
        }
      }
    }
    ts.forEachChild(knoop, bezoek);
  };
  bezoek(bronVan(bestand));
  return { modules: [...modules], tabellen: [...tabellen], geschreven: [...geschreven] };
}

/** De relatieve imports van een bestand als pad vanaf `src`; een pakket blijft zoals het is. */
export const doelVan = (pad: string, module: string): string =>
  module.startsWith('.') ? join(dirname(pad), module).replaceAll('\\', '/') : module;

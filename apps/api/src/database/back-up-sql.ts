import { StringDecoder } from 'node:string_decoder';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { HerstelGeweigerd } from './herstel-gedeeld.js';

// De SQL van `pg_restore -f`, opdracht voor opdracht (AUD-006; ADR-0021, aanvulling 2026-12-23). Het herstel leest hem als stroom:
// in het geheugen staat hoogstens één opdracht, ook als de audittrail miljoenen regels heeft. back-up.sh kiest hoeveel rijen er in
// een INSERT staan (`--rows-per-insert`); daar hangt het piekgebruik van af bij tabellen met lange teksten.
//
// Een puntkomma is alleen een einde buiten een tekst ('...', E'...'), een naam ("..."), een dollar-quote ($$...$$) en commentaar
// (-- ...). pg_dump schrijft geen blokcommentaar buiten een functie. Knipt dit toch ergens verkeerd, dan weigert postgres de
// opdracht en gaat de hele transactie terug.
//
// De controles gebeuren onderweg. Dat de back-up compleet is, weten we pas aan het eind; wie dit leest, doet dat dus binnen de
// transactie en bevestigt haar niet als dit een fout geeft.

const KOP = '-- PostgreSQL database dump';
const SLOT = '-- PostgreSQL database dump complete';
const RESTRICT = /^\\(un)?restrict [A-Za-z0-9]+$/;
// Een grant (of revoke) aan een rol van een gemeente: `<rol>_<gemeente>`, voor elke rol uit DATABASEROLLEN (ADR-0012, ADR-0050). Die lijst,
// en geen eigen: een nieuwe rol valt anders ongemerkt buiten deze controle (#416, LES-0037). pg_dump schrijft per rol een eigen opdracht.
const ROL_VAN_GEMEENTE = new RegExp(
  `^(?:GRANT|REVOKE)\\b.*\\b(?:TO|FROM)\\s+"?((?:${DATABASEROLLEN.join('|')})_[A-Za-z0-9_]+)"?\\s*(?:WITH GRANT OPTION)?$`,
);

// pg_dump schrijft deze nooit. Na een COMMIT zou een fout, ook een slot dat ontbreekt, niet meer alles terugdraaien.
const TRANSACTIE = /^(?:BEGIN|START|COMMIT|END|ROLLBACK|ABORT|PREPARE\s+TRANSACTION)\b/i;

/** Wat er nog open staat midden in een opdracht. */
type Open =
  { soort: 'tekst'; teken: "'" | '"'; escape: boolean } | { soort: 'dollar'; tag: string } | { soort: 'commentaar' };

/**
 * Knipt tekst die in stukken binnenkomt. `regel` krijgt elke regel commentaar en elk psql-commando buiten een opdracht. Leest elk
 * stuk één keer: een opdracht kan tientallen MiB zijn (veel rijen met lange teksten).
 */
class Knipper {
  /** Wat van de opdracht al gelezen is. */
  #delen: string[] = [];
  /** De rest: nog te lezen, met de laatste twee gelezen tekens ervoor. */
  #tekst = '';
  /** Tot hier in `#tekst` is de opdracht gelezen. */
  #i = 0;
  #inOpdracht = false;
  #open: Open | null = null;

  constructor(private readonly regel: (regel: string) => void) {}

  /** De opdrachten die met dit stuk compleet zijn, zonder de puntkomma. */
  *verder(stuk: string, einde = false): Generator<string> {
    this.#tekst += stuk;
    for (;;) {
      if (!this.#inOpdracht && !this.#naarBegin(einde)) return;
      this.#inOpdracht = true;
      const eind = this.#zoekEinde(einde);
      if (eind === null) {
        const gelezen = Math.max(0, this.#i - 2);
        this.#delen.push(this.#tekst.slice(0, gelezen));
        this.#tekst = this.#tekst.slice(gelezen);
        this.#i -= gelezen;
        return;
      }
      const opdracht = this.#delen.join('') + this.#tekst.slice(0, eind);
      this.#delen = [];
      this.#inOpdracht = false;
      this.#weg(eind + 1);
      yield opdracht;
    }
  }

  /** Staat er nog een halve opdracht? */
  get halverwege(): boolean {
    return this.#inOpdracht || this.#tekst.trim() !== '';
  }

  #weg(tot: number): void {
    this.#tekst = this.#tekst.slice(tot);
    this.#i = 0;
  }

  /** Slaat witruimte, commentaar en psql-commando's vóór een opdracht over. False als er meer tekst nodig is. */
  #naarBegin(einde: boolean): boolean {
    for (;;) {
      const begin = this.#tekst.search(/\S/);
      if (begin === -1) {
        this.#weg(this.#tekst.length);
        return false;
      }
      this.#weg(begin);
      const losseRegel = this.#tekst.startsWith('--') || this.#tekst.startsWith('\\');
      if (!losseRegel) return this.#tekst !== '-' || einde;
      const nieuw = this.#tekst.indexOf('\n');
      if (nieuw === -1 && !einde) return false;
      const eind = nieuw === -1 ? this.#tekst.length : nieuw;
      this.regel(this.#tekst.slice(0, eind).trimEnd());
      this.#weg(eind);
    }
  }

  /** De plaats van de puntkomma die de opdracht afsluit, of null als er meer tekst nodig is. */
  #zoekEinde(einde: boolean): number | null {
    const t = this.#tekst;
    while (this.#i < t.length) {
      if (this.#open !== null) {
        if (!this.#sluit(this.#open, einde)) return null;
        continue;
      }
      const speciaal = /['"$;-]/g;
      speciaal.lastIndex = this.#i;
      const j = speciaal.exec(t)?.index ?? t.length;
      this.#i = j;
      const teken = t[j];
      if (teken === undefined) return null;
      if (teken === ';') return j;
      if (teken === "'" || teken === '"') {
        const escape = teken === "'" && /[Ee]/.test(t[j - 1] ?? '') && !/[A-Za-z0-9_$]/.test(t[j - 2] ?? '');
        this.#open = { soort: 'tekst', teken, escape };
        this.#i = j + 1;
      } else if (teken === '-') {
        if (j + 1 === t.length && !einde) return null;
        if (t[j + 1] === '-') this.#open = { soort: 'commentaar' };
        this.#i = j + 1;
      } else {
        // Een dollar: het begin van een dollar-quote, of gewoon een teken in een naam.
        const rest = /\$[A-Za-z0-9_]*\$?/y;
        rest.lastIndex = j;
        const tag = rest.exec(t)?.[0] ?? '$';
        const af = tag.length > 1 && tag.endsWith('$');
        if (!af && j + tag.length === t.length && !einde) return null;
        if (af && !/[A-Za-z0-9_]/.test(t[j - 1] ?? '')) this.#open = { soort: 'dollar', tag };
        this.#i = j + (this.#open === null ? 1 : tag.length);
      }
    }
    return null;
  }

  /** Zoekt het einde van wat open staat. False als er meer tekst nodig is. */
  #sluit(open: Open, einde: boolean): boolean {
    const t = this.#tekst;
    if (open.soort !== 'tekst') {
      const slot = open.soort === 'dollar' ? open.tag : '\n';
      const j = t.indexOf(slot, this.#i);
      if (j === -1) {
        // Het begin van het slot kan er al staan.
        this.#i = Math.max(this.#i, t.length - slot.length + 1);
        return false;
      }
      this.#i = j + slot.length;
      this.#open = null;
      return true;
    }
    for (;;) {
      const quote = t.indexOf(open.teken, this.#i);
      const streep = open.escape ? t.indexOf('\\', this.#i) : -1;
      if (streep !== -1 && (quote === -1 || streep < quote)) {
        if (streep + 1 >= t.length) {
          this.#i = streep;
          return false;
        }
        this.#i = streep + 2;
        continue;
      }
      if (quote === -1) {
        this.#i = t.length;
        return false;
      }
      if (quote + 1 === t.length && !einde) {
        // Volgt er nog een quote, dan is het er een binnen de tekst.
        this.#i = quote;
        return false;
      }
      if (t[quote + 1] === open.teken) {
        this.#i = quote + 2;
        continue;
      }
      this.#i = quote + 1;
      this.#open = null;
      return true;
    }
  }
}

/**
 * Weigert een back-up van een andere gemeente op de grants (#281; ADR-0003: de scheiding geldt ook voor back-ups). Een back-up
 * zonder grants (`--no-acl`) toetst het herstel op de audit.
 */
function eisEigenGemeente(opdracht: string, gemeente: GemeenteId): void {
  const rol = ROL_VAN_GEMEENTE.exec(opdracht)?.[1];
  if (rol !== undefined && !DATABASEROLLEN.some((r) => rol === `${r}_${gemeente}`)) {
    throw new HerstelGeweigerd(`de back-up is van een andere gemeente: een grant aan ${rol}`);
  }
}

/**
 * De invoer, maar een stilte van meer dan `stilte` milliseconden is een fout. Het herstel leest binnen de transactie, met de audit op
 * slot: blijft de pipe hangen, dan zou de gemeente anders blijven wachten.
 */
async function* zonderStilte(
  bron: AsyncIterable<Uint8Array | string>,
  stilte: number,
): AsyncGenerator<Uint8Array | string, void, undefined> {
  const stukken = bron[Symbol.asyncIterator]();
  let stil = false;
  try {
    for (;;) {
      let klok: NodeJS.Timeout | undefined;
      const wacht = new Promise<never>((_, weiger) => {
        klok = setTimeout(() => {
          stil = true;
          weiger(new HerstelGeweigerd(`de invoer stokt: ${stilte / 1000} seconden geen SQL van de back-up`));
        }, stilte);
      });
      const stuk = await Promise.race([stukken.next(), wacht]).finally(() => {
        clearTimeout(klok);
      });
      if (stuk.done === true) return;
      yield stuk.value;
    }
  } finally {
    // Na een stilte zou dit wachten op een stuk dat niet komt; wie de bron opende, sluit hem dan.
    if (!stil) await stukken.return?.();
  }
}

/**
 * De opdrachten in de back-up, op volgorde, zonder puntkomma. Weigert lege of afgebroken invoer (de kop of het slot van pg_dump
 * ontbreekt), `COPY ... FROM stdin` (een back-up zonder `--inserts`: node-pg kan dat niet), elk ander psql-commando dan
 * `\restrict` en `\unrestrict` (die zet pg_dump er sinds 16.10 en 18 omheen), een opdracht over de transactie, een grant aan een rol
 * van een andere gemeente, en invoer die stokt.
 */
export async function* opdrachtenUit(
  bron: AsyncIterable<Uint8Array | string>,
  gemeente: GemeenteId,
  stilte = 60_000,
): AsyncGenerator<string, void, undefined> {
  let kop = false;
  let slot = false;
  const knipper = new Knipper((regel) => {
    if (regel === KOP) kop = true;
    else if (regel === SLOT) slot = true;
    else if (regel.startsWith('\\') && !RESTRICT.test(regel)) {
      throw new HerstelGeweigerd('de SQL van de back-up bevat een psql-commando');
    }
  });
  const controleer = (opdracht: string): string => {
    if (!kop) throw new HerstelGeweigerd('geen SQL van pg_restore: de kop ontbreekt');
    if (slot) throw new HerstelGeweigerd('de SQL van de back-up gaat door na het slot');
    if (/^COPY .* FROM stdin$/.test(opdracht)) {
      throw new HerstelGeweigerd(
        'de back-up bevat COPY: een back-up van vóór --inserts; maak eerst een nieuwe back-up met back-up.sh',
      );
    }
    if (TRANSACTIE.test(opdracht))
      throw new HerstelGeweigerd('de SQL van de back-up bevat een opdracht over de transactie');
    eisEigenGemeente(opdracht, gemeente);
    return opdracht;
  };

  // Een teken van meer bytes kan over twee stukken verdeeld zijn.
  const lezer = new StringDecoder('utf8');
  for await (const stuk of zonderStilte(bron, stilte)) {
    const tekst = typeof stuk === 'string' ? stuk : lezer.write(Buffer.from(stuk.buffer, stuk.byteOffset, stuk.length));
    for (const opdracht of knipper.verder(tekst)) yield controleer(opdracht);
  }
  for (const opdracht of knipper.verder(lezer.end(), true)) yield controleer(opdracht);
  if (!kop) throw new HerstelGeweigerd('geen SQL van pg_restore: de kop ontbreekt');
  if (!slot || knipper.halverwege) {
    throw new HerstelGeweigerd('de SQL van de back-up is niet compleet: het slot ontbreekt');
  }
}

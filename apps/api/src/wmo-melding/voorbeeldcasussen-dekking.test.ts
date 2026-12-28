import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Elke golden case heeft een test met het GC-nummer vooraan in de naam, en die test toetst de
// verwachte uitkomst: de datums, statussen (tussen backticks), meldingen en resterende dagen uit
// de regel "Verwacht" staan in de test zelf. Een test met alleen het goede nummer in de naam is
// dus niet genoeg. En elke golden case zegt wie hem opstelde of beoordeelde en wanneer, of dat hij
// nog een voorstel is (herstelplan 3.4 en 3.5). Dit bestand leest alleen.
//
// De golden cases van elke context tellen mee, en de GC-nummers lopen door over de contexten heen
// (docs/ontwerp/plan-stap-8-en-9.md). De map van wmo-aanvraag, archief of jeugd bestaat pas als de eerste concept-case
// daar is goedgekeurd; tot dan valt ze hier weg. De tests worden in heel apps/api/src gezocht, zodat
// een test in de module van de andere context ook telt.
//
// Een paar cases zijn alleen echt te toetsen tegen een postgres met een back-up en een herstel, zoals GC-189 (een
// herstel brengt een vernietigde zaak niet terug). Die test staat in een shelltest uit SHELLTESTS, als
// `geval "GC-NNN: ...`; daar geldt dezelfde eis, tot het volgende geval of de volgende echo. Een test in apps/api/src
// gaat voor.
const contexten = new URL('../../../../docs/context/', import.meta.url);
const MAPPEN = [
  'wmo-melding/golden-cases/',
  'wmo-aanvraag/golden-cases/',
  'archief/golden-cases/',
  'jeugd/golden-cases/',
];
const hier = new URL('../', import.meta.url);
const SHELLTESTS = [
  'scripts/ci/test-herstel-schema.sh',
  'scripts/ci/test-herstel-toegang.sh',
  'scripts/ci/test-herstel-register.sh',
].map((pad) => new URL(`../../../../${pad}`, import.meta.url));

const casussen = MAPPEN.map((pad) => new URL(pad, contexten))
  .filter((map) => existsSync(map))
  .flatMap((map) => readdirSync(map).map((naam) => ({ naam, map, id: /^(GC-\d{3})-/.exec(naam)?.[1] })))
  .filter((c): c is { naam: string; map: URL; id: string } => c.id !== undefined)
  .sort((a, b) => a.id.localeCompare(b.id));

const testteksten = readdirSync(fileURLToPath(hier), { recursive: true, encoding: 'utf8' })
  .filter((pad) => pad.endsWith('.test.ts') && !pad.endsWith('voorbeeldcasussen-dekking.test.ts'))
  .map((pad) => readFileSync(new URL(pad, hier), 'utf8'))
  .join('\n');
const shellteksten = SHELLTESTS.map((pad) => readFileSync(pad, 'utf8')).join('\n');

/** De regel "Verwacht" uit een golden case, met de regels die erbij horen (ingesprongen). */
function verwacht(naam: string, map: URL): string {
  const tekst = readFileSync(new URL(naam, map), 'utf8');
  const blok = /^- Verwacht:([\s\S]*?)(?=^- |\n\n|$(?![\s\S]))/m.exec(tekst)?.[1] ?? '';
  return blok.replace(/\s+/g, ' ').trim();
}

/** De waarde van het veld "Opgesteld door / datum", of undefined als het veld ontbreekt. */
function opgesteldDoor(naam: string, map: URL): string | undefined {
  return /^- Opgesteld door \/ datum:(.*)$/m.exec(readFileSync(new URL(naam, map), 'utf8'))?.[1]?.trim();
}

/** Wat een test letterlijk moet bevatten om de verwachte uitkomst te toetsen. */
function waarden(regel: string): string[] {
  const datums = regel.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
  const tussenBackticks = [...regel.matchAll(/`([^`]+)`/g)].map((m) => `'${m[1]}'`);
  const meldingen = (regel.match(/\bM-\d+\b/g) ?? []).map((id) => `'${id}'`);
  const dagen = [...regel.matchAll(/\((-?\d+) dag(?:en)? resterend\)/g)].map((m) => `resterendeDagen: ${m[1]}`);
  return [...new Set([...datums, ...tussenBackticks, ...meldingen, ...dagen])];
}

/** De tekst van de test(s) met dit GC-nummer vooraan, tot de volgende it( of describe(; anders het geval uit een shelltest. */
function testVoor(id: string): string {
  const begin = testteksten.search(new RegExp(`it\\(\\s*'${id}: `));
  if (begin < 0) return gevalVoor(id);
  const rest = testteksten.slice(begin + 3);
  const einde = rest.search(/\n\s*(it|describe)\(/);
  return testteksten.slice(begin, einde < 0 ? undefined : begin + 3 + einde);
}

/** Het geval met dit GC-nummer vooraan uit een shelltest, tot het volgende geval of de volgende echo. */
function gevalVoor(id: string): string {
  const begin = shellteksten.search(new RegExp(`^geval "${id}: `, 'm'));
  if (begin < 0) return '';
  const rest = shellteksten.slice(begin + 1);
  const einde = rest.search(/\n(geval |echo )/);
  return shellteksten.slice(begin, einde < 0 ? undefined : begin + 1 + einde);
}

describe('dekking van de golden cases', () => {
  it('vindt golden cases', () => {
    expect(casussen.map((c) => c.id)).toContain('GC-001');
  });

  it('een GC-nummer is één keer uitgegeven, over alle contexten heen', () => {
    const ids = casussen.map((c) => c.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it.each(casussen)('$id heeft een test met dat nummer vooraan in de naam', ({ id }) => {
    expect(testVoor(id)).not.toBe('');
  });

  it.each(casussen)('$id: de regel "Verwacht" noemt iets wat een test kan toetsen', ({ naam, map }) => {
    expect(waarden(verwacht(naam, map))).not.toEqual([]);
  });

  it.each(casussen)('$id: de test bevat de verwachte uitkomst', ({ id, naam, map }) => {
    const test = testVoor(id);
    const ontbrekend = waarden(verwacht(naam, map)).filter((waarde) => !test.includes(waarde));
    expect(ontbrekend, `${id} toetst niet: ${ontbrekend.join(', ')}`).toEqual([]);
  });

  it.each(casussen)(
    '$id: "Opgesteld door / datum" noemt wie en wanneer, of "voorstel, nog niet beoordeeld"',
    ({ naam, map }) => {
      // Een toelichting tussen haakjes achter de datum mag, zoals bij GC-051.
      expect(opgesteldDoor(naam, map)).toMatch(/^(\S.* \/ \d{4}-\d{2}-\d{2}( \(.+\))?|voorstel, nog niet beoordeeld)$/);
    },
  );
});

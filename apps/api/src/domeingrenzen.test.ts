import { describe, expect, it } from 'vitest';
import { DOELEN } from './autorisatie/domain/doel.js';
import { DOMEINEN, type Domein } from './autorisatie/domain/doelomschrijving.js';
import { DOELEN_PER_ROL, ROLLEN } from './autorisatie/domain/rol-doel.js';
import { TEAMROLLEN_PER_DOMEIN } from './autorisatie/domain/teamrollen.js';
import { type Bestand, doelVan, lees, verwijzingen } from './testhulp/grenzen.testhulp.js';
import { WMO_TABELLEN } from './testhulp/wmo-tabellen.testhulp.js';

// De grens tussen de domeinen (ADR-0042, optie 1A; dreigingsmodel `jeugd.md` JG-I6): code van het ene domein importeert
// niets van het andere en noemt geen tabel van het andere. Beide kanten. Een gedeelde module kent geen enkel domein: een domein
// sluit zich bij haar aan. Alleen wat hieronder bij SAMENSTELLING staat, kent de domeinen wel. Een map, tabel of rol die nergens is
// ingedeeld, laat de test falen: anders valt een nieuw domein er stil buiten (AUD-052) of telt het vanzelf als de Wmo (AUD-054).

const MODULES: Readonly<Record<Domein, readonly string[]>> = {
  wmo: ['wmo-melding', 'wmo-aanvraag'],
  jeugd: ['jeugd'],
  // Het betaalproces, en het nagebootste systeem waar het tegen praat (ADR-0049).
  inkomen: ['inkomen', 'betaler', 'financieel-nagebootst'],
};

/** Wat onder `src` geen enkel domein kent. */
const GEDEELD = [
  // Afwijzen, eerst laten reageren en uitstel (ADR-0055); de artikelen en de zinnen staan bij elk domein.
  'afwijzen',
  'app-instellingen.ts',
  'audit',
  'authenticatie',
  'berichtenverkeer',
  'bezet',
  'controle',
  'documentinhoud',
  // Tellen hoelang een zaak in een stap ligt (ADR-0053); welke stappen er zijn, weet elk domein zelf.
  'doorlooptijd',
  'gemeente',
  'gezondheid',
  'grote-json.ts',
  'herverdeling',
  'ik',
  'intrekking',
  'inzending',
  'kalender',
  'kennisgeving',
  'klok.ts',
  'log',
  'main.ts',
  'objectopslag',
  'ondertekening',
  'personen',
  'programmaversie.ts',
  'signaalgrens',
  'volgorde.ts',
  // Doorsturen en sluiten zonder besluit (ADR-0055).
  'zaakeinde',
  'zaakverwijzing.ts',
  'wachtrij',
  // De wijk bij een adres (R-081): elk domein kan haar gebruiken.
  'wijk',
];

/** Wat de domeinen samenbrengt, en waarom dat mag. */
const SAMENSTELLING: Readonly<Record<string, string>> = {
  'app.module.ts': 'zet de API in elkaar',
  archief: 'bewaren en vernietigen gaat over de zaken zelf (ADR-0040, ADR-0041)',
  autorisatie: 'de doelen en rollen van elk domein in één tabel (ADR-0042)',
  beheer: 'telt open werk in elk domein (ADR-0042, optie 4A)',
  berichten: 'één postvak voor de inwoner',
  gebruik: 'de lijst met schermen en formulieren van elk domein (R-087, ADR-0054)',
  database: 'de migraties, het schema en het herstel',
  kennisgever: 'het proces dat de mail van elk domein verstuurt',
  ketenverzender: 'het proces dat de berichten van elk domein verstuurt',
  raadplegingen: 'één lijst voor de inwoner, met een tekst per doel (ADR-0036)',
  testhulp: 'testgegevens',
  vernietiger: 'het beheercommando dat in elk domein vernietigt (ADR-0041)',
};

/** De tabellen per domein. Een nieuwe tabel komt hier of bij de gedeelde. */
const TABELLEN: Readonly<Record<Domein, readonly string[]>> = {
  inkomen: [
    'parameter',
    'inkomensaanvraag',
    'inkomensfeit',
    'inkomensafhandeling',
    'inkomensstukafhandeling',
    'inkomenssluiting',
    'inkomensvernietigingsoordeel',
    'gesloten_inkomensdossier',
    'inkomensrekening',
    'inkomensdocument',
    'inkomensbericht',
    'inkomenskennisgeving',
    'inkomensbericht_voor_kennisgeving',
    'inkomenstoewijzing',
    'inkomensoppakking',
    'inkomen_open_werk',
    'inkomensraadsbesluit',
    'inkomensmelding',
    'inkomensaanvulling',
    'inkomensontvangst',
    'inkomensbeoordeling',
    'inkomensberekening',
    'inkomensberekening_feit',
    'inkomensberekening_parameter',
    'inkomensberekening_andere_kosten',
    'inkomensbesluitconcept',
    'inkomensaanbieding',
    'inkomensbesluit',
    'inkomensterugsturing',
    'draagkrachtperiode',
    'draagkrachtvaststelling',
    'draagkrachtverbruik',
    'inkomensberekening_draagkracht',
    'inkomensbekendmaking',
    'inkomensbekendmaking_verbetering',
    'geldende_inkomensbekendmaking',
    'inkomensinstemming',
    'bekend_betaalkenmerk',
    'betaalafhandeling',
    'betaalantwoord',
    'betaalbeslissing',
    'betaalhervatting',
    'betaallijst',
    'betaallijst_te_lezen',
    'betaalopdracht',
    'betaalpoging',
    'betaalrekening',
    'betaalstop',
    'betaalvergelijking',
    'betaalvrijgave',
    'betaling_bij_besluit',
    'betaling_nagegaan',
    'betaling_om_aan_te_bieden',
    'betaling_voor_betaler',
    'betaling_zonder_aanvraag',
    'gevonden_betaling',
    'gevonden_betaling_uitkomst',
  ],
  // Wie van de twee modules welke tabel bezit, en wat ze van elkaar mogen lezen: `wmo-aanvraag/grenzen.test.ts`.
  wmo: Object.values(WMO_TABELLEN).flat(),
  jeugd: [
    'jeugdaanvraag',
    'jeugdintrekking',
    'jeugdinstemming',
    'jeugdbetrokkenheid',
    'jeugdontvangenbericht',
    'jeugdverzoek',
    'jeugdverwijzingstoets',
    'jeugdgezagsvraag',
    'jeugdgezagsdrager',
    'jeugdbriefopening',
    'nagebootst_verzoekbericht',
    'jeugdbevoegdheid',
    'jeugdtoewijzing',
    'jeugdoppakking',
    'jeugdandereouder',
    'jeugdblokkade',
    'jeugdbeoordeling',
    'jeugddocument',
    'jeugddocumentvrijgave',
    'jeugdwoonplaats',
    'jeugdproduct',
    'jeugdbesluitconcept',
    'jeugdaanbieding',
    'jeugdterugsturing',
    'jeugdreactieverzoek',
    'jeugdreactie',
    'jeugdaanvulverzoek',
    'jeugdaanvulontvangst',
    'jeugdbeslisuitstel',
    'jeugdbesluit',
    'jeugdbesluit_verzending',
    'jeugdbericht',
    'jeugdkennisgeving',
    'jeugdbericht_voor_kennisgeving',
    'jeugdtaakafsluiting',
    'jeugdsluiting',
    'jeugddoorsturing',
    'jeugdzaaksluiting',
    'gesloten_jeugddossier',
    'jeugdaanbiedertoewijzing',
    'jeugduitgaandbericht',
    'jeugdverzendpoging',
    'jeugdretourbericht',
    'jeugdtoewijzingstaak',
    'jeugdketen_aanwijzing',
    'jeugdbericht_te_verzenden',
    'jeugdberichtinhoud_te_verzenden',
  ],
};

/** Tabellen die bij geen domein horen. */
const GEDEELDE_TABELLEN = [
  'audit',
  'team',
  'teamlid',
  'medewerker',
  'beheerdernaam',
  'ooit_ingelogd',
  'team_geschiedenis',
  'teamlid_geschiedenis',
  'medewerker_geschiedenis',
  'teamwijziging',
  'herkomst',
  'persoon',
  'afwezigheid',
  'gemeente_instelling',
  'gebruiksteller',
  'ondertekening',
  'signaalgrens',
  'signaalgrens_wijziging',
  'controle',
  'controle_wijziging',
  'beleid_wijziging',
  'voorstel',
  'voorstel_afhandeling',
  'ondertekening_wijziging',
  'aangeboden_ondertekening',
  'aanbod_wijziging',
  'aangeboden_product',
  'aanvraag_per_voorziening',
  'inrichting_geschiedenis',
  'inrichting_laatst_gewijzigd',
  'aanbieder',
  'instemming_portaal',
  'kennisgevingvoorkeur',
  'kennisgeving_opnieuw_instellen',
  'bewaarcategorie',
  'vernietigingsoordeel',
  'vernietigingsverklaring',
  'te_vernietigen_object',
  'nagebootste_gezagsbron_aanwijzing',
  'wijk',
  'adreswijk',
  'wijktabel',
  'wijkteam',
  'wijkteam_wijziging',
];

/** De rollen per domein. Een nieuwe rol komt hier of bij de gedeelde. */
const ROLLEN_PER_DOMEIN: Readonly<Record<Domein, readonly string[]>> = {
  wmo: ['consulent', 'teamleider', 'toetser', 'besluitvormer'],
  jeugd: ['jeugdconsulent', 'jeugdteamleider', 'jeugdbesluitvormer'],
  inkomen: ['inkomensconsulent', 'inkomensteamleider', 'inkomensbesluitvormer', 'uitkeringsadministrateur'],
};

/** Rollen die bij geen domein horen: zij komen in elk domein, of juist in geen enkel. */
const GEDEELDE_ROLLEN = ['inwoner', 'beheerder', 'goedkeurder', 'systeem', 'beheer'];

const hier = import.meta.dirname;
const bestanden = lees(hier);
const isTest = (pad: string) => pad.endsWith('.test.ts');

const schema = bestanden.find((b) => b.pad === 'database/schema.ts')?.tekst ?? '';
const tabellen = [
  ...(/export interface Schema \{([\s\S]*?)\n\}/.exec(schema)?.[1]?.matchAll(/^ {2}(\w+):/gm) ?? []),
].map((m) => m[1] ?? '');

const deel = (pad: string) => pad.split('/')[0] ?? '';
const domeinVan = (pad: string): Domein | undefined => DOMEINEN.find((d) => MODULES[d].includes(deel(pad)));

/** De mappen en bestanden onder `src` die nergens zijn ingedeeld. Een los testbestand telt niet mee. */
const nietIngedeeld = (paden: readonly string[]) =>
  [...new Set(paden.filter((p) => !(isTest(p) && !p.includes('/'))).map(deel))].filter(
    (d) => domeinVan(d) === undefined && !GEDEELD.includes(d) && !(d in SAMENSTELLING),
  );

/** Wat in dit bestand over de grens gaat: een import uit, of een tabel van, een ander domein dan het eigen. */
function overtredingen(bestand: Bestand): string[] {
  const { pad } = bestand;
  if (deel(pad) in SAMENSTELLING || (isTest(pad) && !pad.includes('/'))) return [];
  const eigen = domeinVan(pad);
  const ander = DOMEINEN.filter((d) => d !== eigen);
  const gevonden = verwijzingen(bestand, tabellen);
  return [
    ...gevonden.modules
      .map((m) => doelVan(pad, m))
      .filter((doel) => ander.some((d) => MODULES[d].includes(deel(doel))))
      .map((doel) => `${pad}: importeert ${doel}`),
    ...gevonden.tabellen
      .filter((t) => ander.some((d) => TABELLEN[d].includes(t)))
      .map((t) => `${pad}: noemt de tabel ${t}`),
  ];
}

/** Alleen de module personen raakt `persoon` en `herkomst`; de rest via haar poort (ADR-0025, aanvulling 2026-10-27). */
const MAG_BIJ_PERSONEN = /^(personen\/adapters\/|database\/|testhulp\/)/;
const personenOvertredingen = (bestand: Bestand): string[] =>
  isTest(bestand.pad) || MAG_BIJ_PERSONEN.test(bestand.pad)
    ? []
    : verwijzingen(bestand, ['persoon', 'herkomst']).tabellen.map((t) => `${bestand.pad}: noemt de tabel ${t}`);

/**
 * De lagen (ADR-0001, ADR-0002), in elke module: het domein kent alleen domeincode, de applicatielaag geen adapter, geen database
 * en geen pakket, alleen wat Node zelf heeft voor een hash.
 */
function laagovertredingen(bestand: Bestand): string[] {
  const { pad } = bestand;
  const laag = /(?:^|\/)(domain|application)\//.exec(pad)?.[1];
  if (laag === undefined || /\.(test|testhulp)\.ts$/.test(pad)) return [];
  const mag = (doel: string) =>
    laag === 'domain'
      ? /(^|\/)domain\//.test(doel) || ['volgorde.js', 'zaakverwijzing.js'].includes(doel)
      : doel === 'node:crypto' ||
        (/^[^:@]+\.js$/.test(doel) && !/(^|\/)(adapters|database)\//.test(doel) && !doel.endsWith('.module.js'));
  return verwijzingen(bestand, [])
    .modules.map((m) => doelVan(pad, m))
    .filter((doel) => !mag(doel))
    .map((doel) => `${pad}: importeert ${doel}`);
}

/** Bestanden met productiecode waarin dit staat. Een migratie telt niet: die verandert nooit en heeft haar eigen kopie. */
const waarStaat = (patroon: RegExp): string[] =>
  bestanden
    .filter((b) => !isTest(b.pad) && !b.pad.startsWith('database/migraties/') && patroon.test(b.tekst))
    .map((b) => b.pad);

describe('een regel die niet van één domein is, staat één keer in de code (AUD-090)', () => {
  it.each([
    ['de zes weken van een termijn', /= 42;/, 'kalender/domain/zes-weken.ts'],
    ['de acht weken om te beslissen', /= 56;/, 'kalender/domain/acht-weken.ts'],
    ['de redenen om te herverdelen', /\[[^\]]*'te hoge belasting'/, 'herverdeling/domain/reden.ts'],
    [
      'de eenheden van de iStandaarden',
      /\[[^\]]*'stuks \(inspanning\)'/,
      'berichtenverkeer/domain/toewijzingsbericht.ts',
    ],
    ['de frequenties van de iStandaarden', /\[[^\]]*'per maand'/, 'berichtenverkeer/domain/toewijzingsbericht.ts'],
  ])('%s', (_wat, patroon, plek) => {
    expect(waarStaat(patroon)).toEqual([plek]);
  });
});

describe('de grens tussen de domeinen (ADR-0042)', () => {
  it('elke map en elk los bestand onder src is ingedeeld, en wat hier staat, bestaat', () => {
    const paden = bestanden.map((b) => b.pad);
    expect(nietIngedeeld(paden)).toEqual([]);
    const ingedeeld = [...DOMEINEN.flatMap((d) => MODULES[d]), ...GEDEELD, ...Object.keys(SAMENSTELLING)];
    expect(ingedeeld.filter((d) => !paden.some((p) => deel(p) === d))).toEqual([]);
    expect(new Set(ingedeeld).size).toBe(ingedeeld.length);
  });

  it('elke tabel uit het schema hoort bij precies één domein of is gedeeld', () => {
    const verdeeld = [...DOMEINEN.flatMap((d) => TABELLEN[d]), ...GEDEELDE_TABELLEN];
    expect(tabellen.length).toBeGreaterThan(50);
    expect([...verdeeld].sort()).toEqual([...tabellen].sort());
  });

  it('elke rol hoort bij precies één domein of is gedeeld (AUD-054)', () => {
    const verdeeld = [...DOMEINEN.flatMap((d) => ROLLEN_PER_DOMEIN[d]), ...GEDEELDE_ROLLEN];
    expect([...verdeeld].sort()).toEqual([...ROLLEN].sort());
  });

  it.each(DOMEINEN)(
    'een rol van %s heeft geen doel van een ander domein, en alleen eigen rollen zitten in een team',
    (d) => {
      const domeinVanDoel = new Map<string, Domein | null>(DOELEN.map((doel) => [doel.code, doel.domein]));
      for (const rol of ROLLEN.filter((r) => ROLLEN_PER_DOMEIN[d].includes(r))) {
        const domeinen = DOELEN_PER_ROL[rol].map((doel) => domeinVanDoel.get(doel));
        expect(
          domeinen.filter((van) => van !== d && van !== null),
          rol,
        ).toEqual([]);
      }
      const { behandelt, leidt } = TEAMROLLEN_PER_DOMEIN[d];
      expect(ROLLEN_PER_DOMEIN[d]).toEqual(expect.arrayContaining([behandelt, leidt]));
    },
  );

  it('geen module van een domein en geen gedeelde module gaat over de grens', () => {
    expect(bestanden.flatMap(overtredingen)).toEqual([]);
    // Ontleedt elk bestand van de API. Alleen duurt dat een seconde, naast de andere tests op een drukke machine soms meer dan vijf.
  }, 30_000);

  it('alleen de module personen noemt de tabellen persoon en herkomst', () => {
    expect(bestanden.flatMap(personenOvertredingen)).toEqual([]);
  });

  it('in elke module kent het domein alleen domeincode, en de applicatielaag geen adapter, database of pakket', () => {
    expect(bestanden.flatMap(laagovertredingen)).toEqual([]);
  });

  describe('de regel zelf, op verzonnen bestanden', () => {
    const jeugd = (tekst: string) => overtredingen({ pad: 'jeugd/application/x.ts', tekst });
    const wmo = (tekst: string) => overtredingen({ pad: 'wmo-melding/application/x.ts', tekst });

    it.each([
      `import { x } from '../../wmo-melding/domain/status.js';`,
      `import '../../wmo-aanvraag/domain/beslistermijn.js';`,
      `export * from '../../wmo-melding/domain/status.js';`,
      `const x = await import('../../wmo-melding/domain/status.js');`,
      `let x: import('../../wmo-melding/domain/status.js').Status;`,
      `vi.mock('../../wmo-melding/domain/status.js');`,
    ])('Jeugd mag niet: %s', (tekst) => {
      expect(jeugd(tekst)).toHaveLength(1);
    });

    it('Inkomen kent geen ander domein, en geen ander kent Inkomen', () => {
      const inkomen = (tekst: string) => overtredingen({ pad: 'inkomen/domain/x.ts', tekst });
      expect(inkomen(`import { x } from '../../jeugd/domain/besluit.js';`)).toHaveLength(1);
      expect(inkomen(`trx.selectFrom('melding')`)).toHaveLength(1);
      expect(inkomen(`import { x } from './centen.js';`)).toEqual([]);
      expect(wmo(`import { x } from '../../inkomen/domain/centen.js';`)).toHaveLength(1);
      expect(jeugd(`import { x } from '../../inkomen/domain/centen.js';`)).toHaveLength(1);
    });

    it.each([
      `trx.selectFrom('melding').select('id')`,
      `trx.selectFrom(['jeugdaanvraag as a', 'melding as m'])`,
      `trx.insertInto('taak').values(x)`,
      `trx.updateTable('bericht')`,
      `q.innerJoin('betrokkenheid', 'a', 'b')`,
      'sql`select 1 from public.melding where id = ${id}`',
      'sql`delete from taak`',
      'sql`select a.id from jeugdaanvraag a, melding m where m.id = a.id`',
      'sql<{ id: string }>`select a.id from jeugdaanvraag a, "melding"`',
      'sql`select 1 from jeugdaanvraag ${sql`join melding on true`}`',
      'sql`select 1 from ${sql.table("melding")}`',
      `sql.ref('melding.id')`,
      `sql.raw('select 1 from jeugdaanvraag a, melding')`,
    ])('Jeugd mag geen tabel van de Wmo noemen: %s', (tekst) => {
      expect(jeugd(tekst)).toHaveLength(1);
    });

    it('de Wmo mag niets van Jeugd', () => {
      expect(wmo(`import { x } from '../../jeugd/domain/gezag.js';`)).toEqual([
        'wmo-melding/application/x.ts: importeert jeugd/domain/gezag.js',
      ]);
      expect(wmo(`trx.selectFrom('jeugdaanvraag')`)).toEqual([
        'wmo-melding/application/x.ts: noemt de tabel jeugdaanvraag',
      ]);
    });

    it('het eigen domein en wat gedeeld is, mag; een kolom of een woord dat als een tabel heet ook', () => {
      const gedeeld = `import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
        // zoals melding m, taak
        trx.selectFrom('persoon'); trx.insertInto('audit'); const objecttype = 'melding';`;
      expect(jeugd(`${gedeeld} trx.selectFrom('jeugdaanvraag'); import { y } from '../domain/y.js';`)).toEqual([]);
      expect(jeugd('sql`insert into jeugdbesluitconcept (aanvraag, versie) values (${a}, 1)`')).toEqual([]);
      expect(jeugd('sql`delete from jeugdbesluit returning aanvraag, id`')).toEqual([]);
      expect(jeugd("sql`select b.aanvraag from jeugdbesluit b where aanvraag = 'melding'`")).toEqual([]);
      expect(wmo(`${gedeeld} trx.selectFrom('melding');`)).toEqual([]);
    });

    it('een gedeelde module mag van geen enkel domein iets', () => {
      expect(
        overtredingen({ pad: 'personen/domain/x.ts', tekst: `import { x } from '../../jeugd/domain/gezag.js';` }),
      ).toHaveLength(1);
      expect(overtredingen({ pad: 'documentinhoud/x.ts', tekst: 'sql`select 1 from melding`' })).toHaveLength(1);
    });

    it('een nieuwe module die niet is ingedeeld, valt op', () => {
      expect(nietIngedeeld(['schuldhulp/domain/x.ts', 'jeugd/x.ts', 'audit/x.ts', 'los.test.ts', 'los.ts'])).toEqual([
        'schuldhulp',
        'los.ts',
      ]);
    });

    it.each([`sql.table('persoon')`, 'sql`select 1 from melding m, persoon p`', `db.selectFrom(['persoon as p'])`])(
      'persoon buiten de module personen mag niet: %s',
      (tekst) => {
        expect(personenOvertredingen({ pad: 'wmo-melding/adapters/x.ts', tekst })).toHaveLength(1);
        expect(personenOvertredingen({ pad: 'personen/adapters/x.ts', tekst })).toEqual([]);
      },
    );

    it.each([
      ['wmo-melding/application/x.ts', `import { sql } from 'kysely';`],
      ['wmo-melding/application/x.ts', `import { MeldingOpslag } from '../adapters/database/melding-opslag.js';`],
      ['wmo-melding/application/x.ts', `import type { Schema } from '../../database/schema.js';`],
      ['wmo-melding/domain/x.ts', `import { x } from '../application/poorten.js';`],
      ['wmo-melding/domain/x.ts', `import type { Schema } from '../../database/schema.js';`],
      ['wmo-melding/domain/x.ts', `import { WmoMeldingModule } from '../wmo-melding.module.js';`],
      ['wmo-melding/domain/x.ts', `import { createHash } from 'node:crypto';`],
    ])('de lagen: %s mag niet: %s', (pad, tekst) => {
      expect(laagovertredingen({ pad, tekst })).toHaveLength(1);
    });
  });
});

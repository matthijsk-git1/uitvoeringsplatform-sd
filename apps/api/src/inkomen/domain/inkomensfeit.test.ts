import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { centen } from './centen.js';
import { feitenVoorDeBeoordeling, feitfout, geldendFeit, type Inkomensfeit } from './inkomensfeit.js';

// ADR-0047, de feiten: wat gold er op een dag, en wat wisten we toen.

const bijdrage = (
  volgnummer: number,
  bedrag: number,
  geldtVanaf: string,
  bekendOp: string,
  vervangt: number | null = null,
): Inkomensfeit => ({
  soort: 'eigen bijdrage',
  volgnummer,
  bedrag: centen(bedrag),
  geldtVanaf: kalenderdatum(geldtVanaf),
  bekendOp: kalenderdatum(bekendOp),
  vervangt,
});
const op = (feiten: readonly Inkomensfeit[], dag: string, bekend = dag) =>
  geldendFeit(feiten, 'eigen bijdrage', kalenderdatum(dag), kalenderdatum(bekend))?.bedrag ?? null;

describe('geldendFeit (ADR-0047)', () => {
  // V-I18, punt 3: de tweede verlaging gold al op 2027-06-07, en de gemeente hoorde het op 2027-06-14.
  const REEKS = [
    bijdrage(1, 42_400, '2027-02-01', '2027-02-08'),
    bijdrage(2, 19_600, '2027-05-03', '2027-05-10'),
    bijdrage(3, 14_600, '2027-06-07', '2027-06-14'),
  ];

  it.each([
    ['vóór de eerste melding is er niets bekend', '2027-02-07', '2027-02-07', null],
    ['het eerste bedrag', '2027-04-01', '2027-04-01', 42_400],
    ['V-I18: op 10 juni kende de gemeente alleen de eerste verlaging', '2027-06-10', '2027-06-10', 19_600],
    ['met wat ze op 14 juni wist, gold op 10 juni al de tweede', '2027-06-10', '2027-06-14', 14_600],
    ['later weten verandert niets aan wat eerder gold', '2027-04-01', '2027-06-14', 42_400],
    ['een feit geldt niet vóór zijn begindatum', '2027-01-31', '2027-06-14', null],
  ])('%s', (_, dag, bekend, verwacht) => {
    expect(op(REEKS, dag, bekend)).toBe(verwacht);
  });

  it('een correctie vervangt het foute feit vanaf de dag waarop ze bekend is, ook met een andere begindatum', () => {
    const feiten = [
      bijdrage(1, 19_600, '2027-01-01', '2027-02-08'),
      bijdrage(2, 16_900, '2027-02-01', '2027-02-20', 1),
    ];
    expect(op(feiten, '2027-02-10', '2027-02-10')).toBe(19_600);
    expect(op(feiten, '2027-02-10', '2027-02-20')).toBe(16_900);
    expect(op(feiten, '2027-01-15', '2027-02-20')).toBeNull();
  });

  it('een correctie van een correctie telt ook', () => {
    const feiten = [
      bijdrage(1, 100, '2027-02-01', '2027-02-08'),
      bijdrage(2, 200, '2027-02-01', '2027-02-09', 1),
      bijdrage(3, 300, '2027-02-01', '2027-02-10', 2),
    ];
    expect(op(feiten, '2027-02-10')).toBe(300);
  });

  it('kijkt alleen naar de gevraagde soort, en de volgorde van de lijst telt niet', () => {
    const inkomen: Inkomensfeit = {
      soort: 'inkomen',
      volgnummer: 9,
      bedrag: centen(144_805),
      geldtVanaf: kalenderdatum('2027-01-01'),
      bekendOp: kalenderdatum('2027-02-08'),
      vervangt: null,
    };
    expect(op([inkomen, ...REEKS.toReversed()], '2027-06-20')).toBe(14_600);
    expect(op([inkomen], '2027-06-20')).toBeNull();
  });
});

describe('feitenVoorDeBeoordeling', () => {
  const inkomen = (volgnummer: number, bedrag: number, geldtVanaf: string, vervangt: number | null): Inkomensfeit => ({
    soort: 'inkomen',
    volgnummer,
    bedrag: centen(bedrag),
    geldtVanaf: kalenderdatum(geldtVanaf),
    bekendOp: kalenderdatum('2027-01-25'),
    vervangt,
  });
  const feiten = [
    inkomen(1, 144_805, '2026-12-01', null),
    // V-I25: het besluit van de Raad komt na de aanvraag.
    bijdrage(2, 19_600, '2027-02-04', '2027-02-04'),
    // Een ander inkomen vanaf maart zegt niets over de aanvraag van januari.
    inkomen(3, 180_000, '2027-03-01', null),
  ];
  const op25januari = () => feitenVoorDeBeoordeling(feiten, kalenderdatum('2027-01-25'), kalenderdatum('2027-03-15'));

  it('het inkomen van de dag van aanvraag, en de eigen bijdrage die er nu is', () => {
    expect(op25januari().inkomen?.volgnummer).toBe(1);
    expect(op25januari()['eigen bijdrage']?.bedrag).toBe(19_600);
    expect(op25januari().leefvorm).toBeNull();
  });
});

describe('feitfout', () => {
  const feiten = [bijdrage(1, 100, '2027-02-01', '2027-02-08'), bijdrage(2, 200, '2027-02-01', '2027-02-09', 1)];
  const vandaag = kalenderdatum('2027-02-10');
  const nieuw = (bekendOp: string, vervangt: number | null, soort: 'inkomen' | 'eigen bijdrage' = 'eigen bijdrage') =>
    feitfout(
      feiten,
      {
        soort,
        bedrag: centen(100),
        geldtVanaf: kalenderdatum('2027-02-01'),
        bekendOp: kalenderdatum(bekendOp),
        vervangt,
      },
      vandaag,
    );

  it.each([
    ['een nieuw feit van vandaag', nieuw('2027-02-10', null), null],
    ['een correctie', nieuw('2027-02-10', 2), null],
    ['morgen bekend', nieuw('2027-02-11', null), 'bekend op in de toekomst'],
    ['een correctie van iets dat er niet is', nieuw('2027-02-10', 7), 'correctie van een onbekend feit'],
    ['een correctie van een andere soort', nieuw('2027-02-10', 2, 'inkomen'), 'correctie van een onbekend feit'],
    [
      'een inkomen vanaf halverwege een maand',
      feitfout(
        feiten,
        {
          soort: 'inkomen',
          bedrag: centen(100),
          geldtVanaf: kalenderdatum('2027-01-15'),
          bekendOp: vandaag,
          vervangt: null,
        },
        vandaag,
      ),
      'inkomen niet vanaf de eerste dag van een maand',
    ],
    ['twee correcties van hetzelfde feit', nieuw('2027-02-10', 1), 'feit is al vervangen'],
  ])('%s', (_, uitkomst, verwacht) => {
    expect(uitkomst).toBe(verwacht);
  });
});

describe('feitfout na een toekenning (R-070)', () => {
  const vandaag = kalenderdatum('2027-05-10');
  const teruggave = (over: object = {}) => ({
    soort: 'teruggave' as const,
    bedrag: centen(22_800),
    betaaldDoor: 'Raad' as const,
    stuk: 'brief van de Raad',
    geldtVanaf: kalenderdatum('2027-05-03'),
    bekendOp: vandaag,
    vervangt: null as number | null,
    ...over,
  });
  const eerder = { ...teruggave(), volgnummer: 6 };

  it.each([
    ['V-I8: een teruggave', teruggave(), null],
    ['een teruggave van morgen', teruggave({ geldtVanaf: kalenderdatum('2027-05-11') }), 'datum in de toekomst'],
    ['een teruggave van niets', teruggave({ bedrag: centen(0) }), 'geen bedrag'],
    ['een correctie: ze was er niet', teruggave({ bedrag: centen(0), vervangt: 6 }), null],
    ['zonder stuk', teruggave({ stuk: ' ' }), 'geen stuk'],
    ['een te lang stuk', teruggave({ stuk: 'x'.repeat(501) }), 'stuk te lang'],
    [
      'een intrekking van morgen',
      {
        soort: 'toevoeging ingetrokken' as const,
        reden: 'onjuiste gegevens' as const,
        geldtVanaf: kalenderdatum('2027-05-11'),
        bekendOp: vandaag,
        vervangt: null,
      },
      'datum in de toekomst',
    ],
  ])('%s', (_, nieuw, verwacht) => {
    expect(feitfout([eerder], nieuw, vandaag)).toBe(verwacht);
  });
});

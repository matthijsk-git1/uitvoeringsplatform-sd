import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { NietBehandelen } from './aanvulling.js';
import type { Beoordelingsuitkomst } from './beoordeling.js';
import { type Bijstandsberekening, type Bijstandsinvoer, berekenAanvraag } from './bijstandsberekening.js';
import { type Centen, centen } from './centen.js';
import {
  type Eerstekern,
  type Besluitkeuzes,
  type Besluitruimte,
  type Besluitvoorstel,
  BESLUITTEKST_VELDEN,
  besluitfout,
  besluitkenmerk,
  GEEN_KEUZES,
  isIngesteld,
  isZelfdeKern,
  isZelfdeOndertekening,
  kernVan,
  MAX_AFWIJKREDEN,
  MAX_MOTIVERING,
  MAX_TERUGSTUURREDEN,
  ontbreektInBesluit,
  schrijfBesluit,
  redenNietBesluiten,
  standVanBesluit,
  terugstuurfout,
  voorstelUit,
} from './inkomensbesluit.js';
import { HEUVELSTAD, VLIETDORP } from './parameters.testhulp.js';
import type { VastgesteldePeriode } from './draagkrachtperiode.js';
import type { Parameterrij } from './parameters.js';

// R-068 Het besluit (docs/context/inkomen/regels.md; ADR-0047).
const AANGEVRAAGD = kalenderdatum('2027-02-08');
const REKENEN: Beoordelingsuitkomst = { uitkomst: 'rekenen' };

function reken(
  invoer: Partial<Bijstandsinvoer>,
  rijen: readonly Parameterrij[] = VLIETDORP,
  perioden: readonly VastgesteldePeriode[] = [],
): Bijstandsberekening {
  const poging = berekenAanvraag(
    {
      noodzakelijkeKosten: centen(42_400),
      maandinkomen: centen(144_805),
      vermogen: { bovenDeGrens: false, getoondeGrens: centen(826_500) },
      andereKosten: [],
      eerdereKosten: null,
      verlaging: null,
      ...invoer,
    },
    AANGEVRAAGD,
    rijen,
    perioden,
  );
  if (poging.soort !== 'berekend') throw new Error(poging.soort);
  return poging.berekening;
}

const KAN: NietBehandelen = {
  stukken: ['bewijs van inkomen'],
  gevraagdOp: kalenderdatum('2027-02-10'),
  uiterlijk: kalenderdatum('2027-02-24'),
  bekendTotEnMet: kalenderdatum('2027-03-24'),
};

const V_I1 = reken({ noodzakelijkeKosten: centen(19_600) });
const V_I3 = reken({ maandinkomen: centen(180_000) });
const V_I4 = reken({ maandinkomen: centen(190_000) });
const V_I5 = reken(
  { noodzakelijkeKosten: centen(10_500), eerdereKosten: { bedrag: centen(5_000), herkomst: 'nota' } },
  HEUVELSTAD,
);

type Voorstel = Exclude<Besluitvoorstel, { readonly soort: 'geen' }>;
const uit = (berekening: Bijstandsberekening) => voorstelUit(REKENEN, { berekening, verouderd: false }) as Voorstel;
const ruimte = (berekening: Bijstandsberekening): Besluitruimte => ({
  voorstel: uit(berekening),
  kanNietBehandelen: null,
});
const keuzes = (anders: Partial<Besluitkeuzes> = {}): Besluitkeuzes => ({
  ...GEEN_KEUZES,
  motivering: 'De kosten zijn aangetoond.',
  ...anders,
});
const afwijking = (bedrag: number, reden = 'Onevenredig voor deze inwoner'): Besluitkeuzes['afwijking'] => ({
  bedrag: bedrag as Centen,
  reden,
});

/** Zoals na een aanvraag via het portaal. */
const BEKEND = { woonsituatie: true, toestemmingPartner: true, rekeningnummer: true };

describe('wat er uit de beoordeling en de berekening volgt', () => {
  it('V-I1 en V-I3: een toekenning van het berekende bedrag', () => {
    expect(uit(V_I1)).toEqual({ soort: 'toekenning', bedrag: 19_600, drempelkeuze: false, afwijkenTot: null });
    expect(uit(V_I3)).toEqual({ soort: 'toekenning', bedrag: 4_996, drempelkeuze: false, afwijkenTot: 42_400 });
  });

  it('V-I4: is de draagkracht hoger dan de kosten, dan een afwijzing wegens draagkracht', () => {
    expect(uit(V_I4)).toEqual({
      soort: 'afwijzing',
      grond: 'draagkracht',
      drempelkeuze: false,
      afwijkenTot: 42_400,
    });
  });

  it('V-I5: onder het drempelbedrag is er iets te kiezen; het systeem weigert niet zelf', () => {
    expect(uit(V_I5)).toMatchObject({ soort: 'toekenning', bedrag: 10_500, drempelkeuze: true });
  });

  it('een vraag met nee geeft een afwijzing met die reden, ook als er ooit is gerekend', () => {
    const wegens = (o: Extract<Beoordelingsuitkomst, { uitkomst: 'afwijzen' }>['wegens']) =>
      voorstelUit({ uitkomst: 'afwijzen', wegens: o }, { berekening: V_I1, verouderd: false });
    expect(wegens('noodzaak')).toEqual({
      soort: 'afwijzing',
      grond: 'noodzaak',
      drempelkeuze: false,
      afwijkenTot: null,
    });
    expect(wegens('uitzondering')).toMatchObject({ grond: 'te laat' });
  });

  it('zonder een beoordeling en een berekening die nog klopt, is er geen besluit', () => {
    const geen = (reden: string) => ({ soort: 'geen', reden });
    expect(voorstelUit(null, null)).toEqual(geen('beoordeling niet klaar'));
    expect(voorstelUit({ uitkomst: 'onvolledig', ontbreekt: ['kosten'] }, null)).toEqual(
      geen('beoordeling niet klaar'),
    );
    expect(voorstelUit(REKENEN, null)).toEqual(geen('berekening nodig'));
    expect(voorstelUit(REKENEN, { berekening: V_I1, verouderd: true })).toEqual(geen('berekening verouderd'));
  });
});

describe('wat de consulent kiest', () => {
  it('weigeren om het drempelbedrag is een keuze, en alleen als het voorstel daarom vraagt', () => {
    expect(ontbreektInBesluit(uit(V_I5), keuzes(), BEKEND)).toEqual(['keuze over het drempelbedrag']);
    expect(ontbreektInBesluit(uit(V_I5), keuzes({ weigertOmDrempel: false }), BEKEND)).toEqual([]);
    expect(kernVan(ruimte(V_I5), keuzes({ weigertOmDrempel: false }))).toEqual({ soort: 'toekenning', bedrag: 10_500 });
    expect(kernVan(ruimte(V_I5), keuzes({ weigertOmDrempel: true }))).toEqual({
      soort: 'afwijzing',
      grond: 'drempelbedrag',
    });
    expect(besluitfout(ruimte(V_I1), keuzes({ weigertOmDrempel: false }))).toBe(
      'geen keuze over het drempelbedrag nodig',
    );
  });

  it('afwijken van het beleid kan alleen naar een hoger bedrag, tot de kosten, en met een reden', () => {
    const fout = (voorstel: Voorstel, anders: Partial<Besluitkeuzes>) =>
      besluitfout({ voorstel, kanNietBehandelen: null }, keuzes(anders));
    expect(fout(uit(V_I4), { afwijking: afwijking(1) })).toBeNull();
    expect(kernVan(ruimte(V_I4), keuzes({ afwijking: afwijking(20_000) }))).toEqual({
      soort: 'toekenning',
      bedrag: 20_000,
    });
    expect(fout(uit(V_I3), { afwijking: afwijking(42_400) })).toBeNull();
    expect(fout(uit(V_I3), { afwijking: afwijking(42_401) })).toBe('afwijkend bedrag past niet');
    expect(fout(uit(V_I3), { afwijking: afwijking(4_996) })).toBe('afwijkend bedrag past niet');
    expect(fout(uit(V_I3), { afwijking: afwijking(5_000, ' ') })).toBe('afwijken zonder reden');
    expect(fout(uit(V_I3), { afwijking: afwijking(5_000, 'x'.repeat(MAX_AFWIJKREDEN + 1)) })).toBe(
      'reden voor afwijken te lang',
    );
    // De hele eigen bijdrage is al bijstand, of de vraag was nee.
    expect(fout(uit(V_I1), { afwijking: afwijking(19_600) })).toBe('afwijken past niet');
    const nee = voorstelUit({ uitkomst: 'afwijzen', wegens: 'kosten' }, null) as Voorstel;
    expect(fout(nee, { afwijking: afwijking(100) })).toBe('afwijken past niet');
  });

  it('een motivering hoort er altijd bij, maar een concept mag nog zonder', () => {
    expect(ontbreektInBesluit(uit(V_I1), GEEN_KEUZES, BEKEND)).toEqual(['motivering']);
    expect(ontbreektInBesluit({ soort: 'geen', reden: 'berekening nodig' }, keuzes(), BEKEND)).toEqual([]);
    expect(besluitfout(ruimte(V_I1), GEEN_KEUZES)).toBeNull();
    expect(besluitfout(ruimte(V_I1), keuzes({ motivering: 'x'.repeat(MAX_MOTIVERING + 1) }))).toBe(
      'motivering te lang',
    );
  });
});

describe('R-097: na een aanvraag op papier kan er iets ontbreken', () => {
  const zonder = (wat: keyof typeof BEKEND) => ({ ...BEKEND, [wat]: false });
  const afwijzing = voorstelUit({ uitkomst: 'afwijzen', wegens: 'kosten' }, null);

  it('zonder woonsituatie is er geen inhoudelijk besluit', () => {
    expect(ontbreektInBesluit(uit(V_I1), keuzes(), zonder('woonsituatie'))).toEqual(['woonsituatie']);
    expect(ontbreektInBesluit(afwijzing, keuzes(), zonder('woonsituatie'))).toEqual(['woonsituatie']);
  });

  it('zonder rekeningnummer is er geen toekenning, en wel een afwijzing', () => {
    expect(ontbreektInBesluit(uit(V_I1), keuzes(), zonder('rekeningnummer'))).toEqual(['rekeningnummer']);
    expect(ontbreektInBesluit(afwijzing, keuzes(), zonder('rekeningnummer'))).toEqual([]);
    const geweigerd = keuzes({ weigertOmDrempel: true });
    expect(ontbreektInBesluit(uit(V_I5), geweigerd, zonder('rekeningnummer'))).toEqual([]);
    const meer = keuzes({ afwijking: afwijking(1) });
    expect(ontbreektInBesluit(uit(V_I4), meer, zonder('rekeningnummer'))).toEqual(['rekeningnummer']);
  });

  it('zonder antwoord van de partner is er geen inhoudelijk besluit (R-098)', () => {
    expect(ontbreektInBesluit(uit(V_I1), keuzes(), zonder('toestemmingPartner'))).toEqual(['toestemming partner']);
    expect(ontbreektInBesluit(afwijzing, keuzes(), zonder('toestemmingPartner'))).toEqual(['toestemming partner']);
  });

  it('niet behandelen kan ook zonder dit alles', () => {
    const geen = { woonsituatie: false, toestemmingPartner: false, rekeningnummer: false };
    expect(ontbreektInBesluit(uit(V_I1), keuzes({ nietBehandelen: true }), geen)).toEqual([]);
  });
});

describe('V-I28: niet behandelen als gevraagde stukken uitbleven (B-007 art. 4:5)', () => {
  const NB = {
    ...GEEN_KEUZES,
    motivering: 'Zonder dit bewijs is de draagkracht niet te bepalen.',
    nietBehandelen: true,
  };
  const geen = { soort: 'geen', reden: 'beoordeling niet klaar' } as const;
  const kan: Besluitruimte = { voorstel: geen, kanNietBehandelen: KAN };

  it('de consulent kiest het, ook als de beoordeling niet klaar is of het voorstel iets anders zegt', () => {
    const kern = { soort: 'niet behandelen', stukken: ['bewijs van inkomen'] };
    expect(kernVan(kan, NB)).toEqual(kern);
    expect(kernVan({ ...kan, voorstel: uit(V_I5) }, NB)).toEqual(kern);
    // Zonder die keuze verandert er niets aan het voorstel.
    expect(kernVan(kan, keuzes())).toBeNull();
    expect(kernVan({ ...kan, voorstel: uit(V_I1) }, keuzes())).toEqual({ soort: 'toekenning', bedrag: 19_600 });
    expect(ontbreektInBesluit(uit(V_I5), NB, BEKEND)).toEqual([]);
    expect(ontbreektInBesluit(geen, { ...NB, motivering: ' ' }, BEKEND)).toEqual(['motivering']);
  });

  it('het kan alleen als er stukken uitbleven, en zonder de keuzes van een inhoudelijk besluit', () => {
    expect(besluitfout({ ...kan, kanNietBehandelen: null }, NB)).toBe('niet behandelen past niet');
    expect(kernVan({ ...kan, kanNietBehandelen: null }, NB)).toBeNull();
    expect(besluitfout({ ...kan, voorstel: uit(V_I5) }, { ...NB, weigertOmDrempel: true })).toBe(
      'geen keuze over het drempelbedrag nodig',
    );
    expect(besluitfout({ ...kan, voorstel: uit(V_I4) }, { ...NB, afwijking: afwijking(100) })).toBe(
      'afwijken past niet',
    );
  });

  it('komt er een stuk bij, dan is het een ander besluit', () => {
    const nb = (...stukken: Extract<Eerstekern, { soort: 'niet behandelen' }>['stukken']) =>
      ({ soort: 'niet behandelen', stukken }) as const;
    expect(isZelfdeKern(nb('bewijs van inkomen'), nb('bewijs van inkomen'))).toBe(true);
    expect(isZelfdeKern(nb('bewijs van inkomen', 'nota van de advocaat'), nb('bewijs van inkomen'))).toBe(false);
    expect(isZelfdeKern(nb('bewijs van inkomen'), { soort: 'afwijzing', grond: 'kosten' })).toBe(false);
  });

  it('de brief zegt wat er ontbreekt, dat opnieuw aanvragen kan, en waar bezwaar kan', () => {
    const tekst = schrijfBesluit({
      gemeente: 'Vlietdorp',
      aanvraagdatum: AANGEVRAAGD,
      kern: { soort: 'niet behandelen', stukken: ['bewijs van inkomen', 'nota van de advocaat'] },
      keuzes: NB,
      berekening: null,
      kanNietBehandelen: KAN,
      ondertekening: { functie: null, mandaatbesluit: null },
    });
    expect(tekst).toMatchObject({
      besluit:
        'Wij behandelen uw aanvraag van 8 februari 2027 om bijzondere bijstand niet, omdat wij niet alle stukken hebben die daarvoor nodig zijn.',
      motivering: NB.motivering,
      uitleg: [
        'Op 10 februari 2027 vroegen wij u om uw aanvraag aan te vullen, uiterlijk op 24 februari 2027. Wij hebben uw bewijs van inkomen en ' +
          'de nota van uw advocaat niet gekregen.',
        'U kunt opnieuw bijzondere bijstand aanvragen. Dan telt de dag van uw nieuwe aanvraag.',
      ],
      berekening: [],
      wettelijkVoorschrift: 'Algemene wet bestuursrecht, art. 4:5',
    });
    expect(tekst.rechtsmiddelen).toMatch(/binnen zes weken .* bezwaar/);
  });
});

describe('de stand en de ondertekening', () => {
  it('volgen uit wat er is vastgelegd', () => {
    const nee = { aangeboden: false, teruggestuurd: false, vastgesteld: false, bekendgemaakt: false };
    expect(standVanBesluit({ ...nee, versie: 0 })).toBe('geen concept');
    expect(standVanBesluit({ ...nee, versie: 2 })).toBe('concept');
    expect(standVanBesluit({ ...nee, versie: 2, aangeboden: true })).toBe('wacht op vaststellen');
    // Ook als er na het terugsturen iets veranderde.
    expect(standVanBesluit({ ...nee, versie: 2, teruggestuurd: true })).toBe('teruggestuurd');
    expect(standVanBesluit({ ...nee, versie: 2, aangeboden: true, teruggestuurd: true })).toBe('teruggestuurd');
    expect(standVanBesluit({ ...nee, versie: 2, vastgesteld: true })).toBe('vastgesteld, nog te versturen');
    expect(standVanBesluit({ ...nee, versie: 2, vastgesteld: true, bekendgemaakt: true })).toBe('bekendgemaakt');
  });

  it('wie voorbereidde, besluit niet zelf; terugsturen vraagt een reden', () => {
    expect(redenNietBesluiten('u-ivo', ['u-ivo', 'u-imre'])).toBe('eigen zaak');
    expect(redenNietBesluiten('u-ines', ['u-ivo', 'u-imre'])).toBeNull();
    expect(terugstuurfout(' ')).toBe('geen reden');
    expect(terugstuurfout('x'.repeat(MAX_TERUGSTUURREDEN + 1))).toBe('reden te lang');
    expect(terugstuurfout('De nota ontbreekt')).toBeNull();
  });

  it('het kenmerk noemt het jaar en het nummer uit de reeks', () => {
    expect(besluitkenmerk(kalenderdatum('2027-03-01'), 12)).toBe('B-2027-000012');
    expect(besluitkenmerk(kalenderdatum('2027-03-01'), 1_234_567)).toBe('B-2027-1234567');
  });

  it('zonder functie of mandaatbesluit is een gemeente niet ingesteld', () => {
    const o = { functie: 'teammanager Inkomen', mandaatbesluit: 'Mandaat 2027' };
    expect(isIngesteld(o)).toBe(true);
    expect([isIngesteld({ ...o, functie: null }), isIngesteld({ ...o, mandaatbesluit: null })]).toEqual([false, false]);
    expect(isZelfdeOndertekening(o, { ...o })).toBe(true);
    expect(isZelfdeOndertekening(o, { ...o, mandaatbesluit: 'Mandaat 2028' })).toBe(false);
  });

  it('twee besluiten zijn gelijk bij dezelfde soort en hetzelfde bedrag of dezelfde grond', () => {
    const toe = (bedrag: number) => ({ soort: 'toekenning', bedrag: centen(bedrag) }) as const;
    const af = (grond: 'kosten' | 'noodzaak') => ({ soort: 'afwijzing', grond }) as const;
    expect([isZelfdeKern(toe(1), toe(1)), isZelfdeKern(af('kosten'), af('kosten'))]).toEqual([true, true]);
    expect([
      isZelfdeKern(toe(1), toe(2)),
      isZelfdeKern(af('kosten'), af('noodzaak')),
      isZelfdeKern(toe(1), af('kosten')),
      isZelfdeKern(af('kosten'), toe(1)),
    ]).toEqual([false, false, false, false]);
  });
});

describe('de tekst van het besluit', () => {
  const ondertekening = { functie: 'teammanager Inkomen', mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)' };
  const schrijf = (berekening: Bijstandsberekening, anders: Partial<Besluitkeuzes> = {}) =>
    schrijfBesluit({
      gemeente: 'Vlietdorp',
      aanvraagdatum: AANGEVRAAGD,
      kern: kernVan(ruimte(berekening), keuzes(anders)) as Eerstekern,
      keuzes: keuzes(anders),
      berekening,
      kanNietBehandelen: null,
      ondertekening,
    });

  it('V-I1: noemt bedrag, bestemming, berekening, betaaltermijn, bezwaar en namens wie', () => {
    const tekst = schrijf(V_I1);
    expect(Object.keys(tekst).sort()).toEqual([...BESLUITTEKST_VELDEN].sort());
    expect(tekst.besluit).toBe(
      'Op uw aanvraag van 8 februari 2027 kennen wij u € 196,00 bijzondere bijstand toe, voor de eigen bijdrage voor uw advocaat.',
    );
    expect(tekst.uitleg.join(' ')).toMatch(/geen lening.*binnen zes weken.*Raad voor Rechtsbijstand/);
    expect(tekst).toMatchObject({
      motivering: 'De kosten zijn aangetoond.',
      afwijking: null,
      wettelijkVoorschrift: 'Participatiewet, art. 35 lid 1 en 48 lid 1',
      namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Inkomen',
      mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)',
    });
    expect(tekst.rechtsmiddelen).toMatch(/binnen zes weken .* bezwaar .* van Vlietdorp/);
  });

  it('V-I3: de stappen van de berekening in gewone taal', () => {
    expect(schrijf(V_I3).berekening).toEqual([
      { stap: 'Uw inkomen per maand', uitkomst: '€ 1.800,00' },
      { stap: 'Dit deel telt niet mee: 120% van de bijstandsnorm van € 1.448,05', uitkomst: '€ 1.737,66' },
      { stap: 'Wat u daarboven heeft', uitkomst: '€ 62,34' },
      { stap: 'Wat u uit uw inkomen kunt betalen: 50% daarvan, over 12 maanden', uitkomst: '€ 374,04' },
      { stap: 'Wat u uit uw vermogen kunt betalen: alles boven € 8.265,00', uitkomst: '€ 0,00' },
      { stap: 'Samen, voor 1 februari 2027 tot en met 31 januari 2028', uitkomst: '€ 374,04' },
      { stap: 'Uw eigen bijdrage voor de advocaat', uitkomst: '€ 424,00' },
      { stap: 'Dit deel betaalt u zelf', uitkomst: '€ 374,04' },
      { stap: 'Dit blijft over', uitkomst: '€ 49,96' },
    ]);
  });

  it('V-I22: binnen een lopende periode staat er wat eerder is vastgesteld en wat er nog over is', () => {
    const perioden = [
      {
        ...V_I3.periode,
        vaststelling: 1,
        bedrag: centen(37_404),
        verbruik: [{ aanvraag: 'IA-1', bedrag: centen(10_500), herkomst: null }],
      },
    ];
    const DAGEN = 'voor 1 februari 2027 tot en met 31 januari 2028';
    expect(schrijf(reken({ maandinkomen: centen(180_000) }, VLIETDORP, perioden)).berekening).toEqual([
      { stap: `Wat u volgens een eerder besluit zelf kunt betalen, ${DAGEN}`, uitkomst: '€ 374,04' },
      { stap: 'Daarvan ging al op aan eerdere kosten', uitkomst: '€ 105,00' },
      { stap: 'Dit is er nog over', uitkomst: '€ 269,04' },
      { stap: 'Uw eigen bijdrage voor de advocaat', uitkomst: '€ 424,00' },
      { stap: 'Dit deel betaalt u zelf', uitkomst: '€ 269,04' },
      { stap: 'Dit blijft over', uitkomst: '€ 154,96' },
    ]);
    const lager = schrijf(reken({ maandinkomen: centen(175_766), verlaging: 'Verzoek' }, VLIETDORP, perioden));
    expect(lager.berekening.map((s) => s.stap.split(',')[0])).toEqual([
      'Wat u volgens een eerder besluit zelf kunt betalen',
      'Uw inkomen per maand',
      'Dit deel telt niet mee: 120% van de bijstandsnorm van € 1.448',
      'Wat u daarboven heeft',
      'Wat u uit uw inkomen kunt betalen: 50% daarvan',
      'Wat u uit uw vermogen kunt betalen: alles boven € 8.265',
      'Samen',
      'Wij rekenen op uw verzoek met het lagere bedrag',
      'Daarvan ging al op aan eerdere kosten',
      'Dit is er nog over',
      'Uw eigen bijdrage voor de advocaat',
      'Dit deel betaalt u zelf',
      'Dit blijft over',
    ]);
    expect(JSON.stringify(lager)).not.toMatch(/IA-1|Verzoek/);
  });

  it('een halve cent in een tussenstap blijft staan, en andere kosten staan erbij zonder waar ze uit blijken', () => {
    const rijen = VLIETDORP.map((r) => (r.naam === 'vrijgesteld percentage' ? { ...r, waarde: 11_000 } : r));
    const tekst = schrijf(
      reken(
        { maandinkomen: centen(170_000), andereKosten: [{ bedrag: centen(5_000), herkomst: 'Synthetische nota' }] },
        rijen,
      ),
    );
    const uitkomst = (begin: string) => tekst.berekening.find((s) => s.stap.startsWith(begin))?.uitkomst;
    expect(uitkomst('Dit deel telt niet mee')).toBe('€ 1.592,855');
    expect(uitkomst('Daarvan betaalde u al')).toBe('€ 50,00');
    expect(JSON.stringify(tekst)).not.toContain('Synthetische nota');
  });

  it('V-I4 en V-I5: een afwijzing noemt de reden, en bij de drempel ook de vergelijking', () => {
    expect(schrijf(V_I4)).toMatchObject({
      besluit:
        'Op uw aanvraag van 8 februari 2027 geven wij u geen bijzondere bijstand voor de eigen bijdrage voor uw advocaat, omdat u deze kosten volgens de berekening zelf kunt betalen.',
      uitleg: [],
      wettelijkVoorschrift: 'Participatiewet, art. 35 lid 1',
    });
    const drempel = schrijf(V_I5, { weigertOmDrempel: true });
    expect(drempel.wettelijkVoorschrift).toBe('Participatiewet, art. 35 lid 2');
    expect(drempel.berekening.slice(-2)).toEqual([
      { stap: 'Uw bijzondere kosten in twaalf maanden, met deze kosten erbij', uitkomst: '€ 155,00' },
      { stap: 'Het drempelbedrag', uitkomst: '€ 181,00' },
    ]);
    expect(schrijf(V_I5, { weigertOmDrempel: false }).berekening.at(-1)?.stap).toBe('Dit blijft over');
  });

  it('wijkt de gemeente af, dan staat de reden erbij; zonder ondertekening staat er niet namens wie', () => {
    expect(schrijf(V_I4, { afwijking: afwijking(20_000, ' Onevenredig ') })).toMatchObject({
      afwijking: 'Onevenredig',
      kern: { soort: 'toekenning', bedrag: 20_000 },
    });
    const zonder = schrijfBesluit({
      gemeente: 'Vlietdorp',
      aanvraagdatum: AANGEVRAAGD,
      kern: { soort: 'afwijzing', grond: 'kosten' },
      keuzes: keuzes(),
      berekening: null,
      kanNietBehandelen: null,
      ondertekening: { functie: null, mandaatbesluit: null },
    });
    expect(zonder).toMatchObject({ berekening: [], namens: null, mandaatbesluit: null });
  });
});

import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Bijstandsberekening, rekenNa } from './bijstandsberekening.js';
import { type Centen, centen, minderMaarNietOnderNul, som } from './centen.js';
import { type Feitsoort, geldendFeit, type Inkomensfeit } from './inkomensfeit.js';

// R-070 De Raad verandert de eigen bijdrage nadat de gemeente bijstand toekende (docs/context/inkomen/regels.md; ADR-0047; V-I8, V-I18, V-I26).
// - B-073 art. 58 lid 2 onder f 2° [F]: de gemeente KAN terugvorderen als de inwoner voor dezelfde bestemming daarna een vergoeding kreeg.
// - B-095 [F]: wie de eigen bijdrage nooit betaalde, krijgt niets terug. Dan past deze grond niet, en is er een taak voor een mens [P].
// Eigen productregels [P]:
// - Opnieuw rekenen gaat met de nieuwe eigen bijdrage en verder dezelfde invoer, parameters en regels als toen: anders vermengt het verschil twee oorzaken.
// - Terugvorderen kan tot het verschil, en nooit meer dan de inwoner terugkreeg. Wat een eerder vervolgbesluit al afwoog, telt niet nog een keer.
// - Week de gemeente bij de toekenning af van haar beleid, dan blijft het deel dat de inwoner zelf betaalt gelijk ([Q] J17).
// - Het verbruik van de draagkracht verandert niet; de consulent ziet hoeveel er vrij zou komen ([Q] J15).
// - Een nieuw stuk is een taak. Tot ze klaar is, komt er geen later besluit: er kan iets in staan wat het verandert (V-I34; akkoord van Matthijs op 2026-12-28).
// - Er volgt nooit vanzelf een besluit. Een taak staat nergens: ze volgt uit de feiten, en gaat weg met een besluit of doordat een mens haar afhandelt.

/** Het vastgestelde eerste besluit, een toekenning. */
export interface EersteBesluit {
  readonly bedrag: Centen;
  readonly berekening: Bijstandsberekening;
  /** Het laatste feit waar het op rust; alles daarna is nieuw. */
  readonly feit: number;
}

export interface Vervolg {
  readonly toegekend: Centen;
  readonly eigenBijdrageToen: Centen;
  readonly eigenBijdrageNu: Centen;
  /** De bijstand met de nieuwe eigen bijdrage en verder alles zoals toen. */
  readonly bijstandNu: Centen;
  readonly verschil: Centen;
  /** Alles wat de inwoner aantoonbaar terugkreeg. */
  readonly teruggekregen: Centen;
  /** Waar eerdere vervolgbesluiten al over gingen, ook als de gemeente er deels van afzag. */
  readonly eerderBesloten: Centen;
  /** Het meeste dat nu terug te vorderen is. */
  readonly hoogstens: Centen;
  /** Zoveel draagkracht kwam er achteraf vrij; het systeem doet er niets mee. */
  readonly draagkrachtVrij: Centen;
}

/** De feiten van na het besluit die niet zijn gecorrigeerd. */
function nieuweFeiten<S extends Feitsoort>(
  feiten: readonly Inkomensfeit[],
  soort: S,
  na: number,
): Extract<Inkomensfeit, { soort: S }>[] {
  const vervangen = new Set(feiten.map((f) => f.vervangt));
  return feiten.filter(
    (f): f is Extract<Inkomensfeit, { soort: S }> =>
      f.soort === soort && f.volgnummer > na && !vervangen.has(f.volgnummer),
  );
}

export function vervolgOp(
  { bedrag, berekening, feit }: EersteBesluit,
  feiten: readonly Inkomensfeit[],
  /** Per eerder vervolgbesluit het meeste dat toen terug te vorderen was. */
  eerder: readonly Centen[],
  vandaag: Kalenderdatum,
): Vervolg {
  const toen = berekening.invoer.noodzakelijkeKosten;
  const nu =
    geldendFeit(nieuweFeiten(feiten, 'eigen bijdrage', feit), 'eigen bijdrage', vandaag, vandaag)?.bedrag ?? toen;
  const opnieuw = rekenNa(
    { ...berekening, invoer: { ...berekening.invoer, noodzakelijkeKosten: nu } },
    berekening.periode.begin,
  );
  const bijstandNu =
    bedrag === berekening.bijstand ? opnieuw.bijstand : minderMaarNietOnderNul(nu, centen(toen - bedrag));
  const verschil = minderMaarNietOnderNul(bedrag, bijstandNu);
  const teruggekregen = som(nieuweFeiten(feiten, 'teruggave', feit).map((f) => f.bedrag));
  const eerderBesloten = som(eerder);
  return {
    toegekend: bedrag,
    eigenBijdrageToen: toen,
    eigenBijdrageNu: nu,
    bijstandNu,
    verschil,
    teruggekregen,
    eerderBesloten,
    hoogstens: minderMaarNietOnderNul(centen(Math.min(verschil, teruggekregen)), eerderBesloten),
    draagkrachtVrij: minderMaarNietOnderNul(minderMaarNietOnderNul(toen, nu), verschil),
  };
}

export const VERVOLGTAAKSOORTEN = [
  'terugvordering beoordelen',
  'teruggave nagaan',
  'eigen bijdrage hoger',
  'toevoeging ingetrokken',
  'terugvordering te hoog',
] as const;
export type Vervolgtaaksoort = (typeof VERVOLGTAAKSOORTEN)[number];

/** Iets voor de consulent, met het feit waar het van komt. */
export interface Feittaak {
  readonly soort: Vervolgtaaksoort;
  readonly feit: number;
}

/** Een stuk dat na het besluit binnenkwam en dat de consulent nog niet beoordeelde (V-I34). */
export interface Stuktaak {
  readonly soort: 'stuk beoordelen';
  readonly stuk: string;
}

export type Vervolgtaak = Feittaak | Stuktaak;

export const isStuktaak = (taak: Vervolgtaak): taak is Stuktaak => taak.soort === 'stuk beoordelen';

/** `terugvordering beoordelen` gaat alleen weg met een besluit; de rest als een mens het feit afhandelt, en dat kan pas als er niets terug te vorderen is. */
export function vervolgtaken(
  feiten: readonly Inkomensfeit[],
  eersteFeit: number,
  { verschil, teruggekregen, eerderBesloten, eigenBijdrageToen, hoogstens }: Vervolg,
  afgehandeld: ReadonlySet<number>,
  vandaag: Kalenderdatum,
  /** Wat de gemeente met eerdere vervolgbesluiten samen terugvorderde. */
  gevorderd: Centen,
): readonly Feittaak[] {
  const bijdragen = nieuweFeiten(feiten, 'eigen bijdrage', eersteFeit);
  const nu = geldendFeit(bijdragen, 'eigen bijdrage', vandaag, vandaag);
  const daarvoor = geldendFeit(
    bijdragen.filter((f) => f !== nu),
    'eigen bijdrage',
    vandaag,
    vandaag,
  );
  const teruggave = nieuweFeiten(feiten, 'teruggave', eersteFeit).at(-1);
  const taken: Feittaak[] = [];
  if (teruggave !== undefined && hoogstens > 0)
    taken.push({ soort: 'terugvordering beoordelen', feit: teruggave.volgnummer });
  if (nu !== null && !afgehandeld.has(nu.volgnummer)) {
    if (nu.bedrag > (daarvoor?.bedrag ?? eigenBijdrageToen)) {
      taken.push({ soort: 'eigen bijdrage hoger', feit: nu.volgnummer });
    }
    if (verschil > Math.max(teruggekregen, eerderBesloten)) {
      taken.push({ soort: 'teruggave nagaan', feit: nu.volgnummer });
    }
  }
  for (const { volgnummer } of nieuweFeiten(feiten, 'toevoeging ingetrokken', eersteFeit)) {
    if (!afgehandeld.has(volgnummer)) taken.push({ soort: 'toevoeging ingetrokken', feit: volgnummer });
  }
  // Een feit van daarna, bijvoorbeeld een correctie, laat zien dat er te veel is teruggevorderd. Herstellen zit niet in de route (J19).
  const laatste = Math.max(...feiten.map((f) => f.volgnummer));
  if (gevorderd > Math.min(verschil, teruggekregen) && !afgehandeld.has(laatste)) {
    taken.push({ soort: 'terugvordering te hoog', feit: laatste });
  }
  return taken;
}

/** [P] Een grens tegen misbruik. */
export const MAX_TOELICHTING = 2_000;

/** Wat de consulent met een taak deed, in vrije tekst over een inwoner: nooit loggen, nooit in de audit (R-072). */
export function toelichtingsfout(toelichting: string): 'geen toelichting' | 'toelichting te lang' | null {
  if (toelichting.trim() === '') return 'geen toelichting';
  return toelichting.length > MAX_TOELICHTING ? 'toelichting te lang' : null;
}

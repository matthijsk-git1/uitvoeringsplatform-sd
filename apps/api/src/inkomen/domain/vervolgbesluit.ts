import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Berekeningsstap } from './berekeningsuitleg.js';
import { type Centen, formatteerBedrag } from './centen.js';
import {
  type Besluittekst,
  MAX_MOTIVERING,
  type Ondertekening,
  SJABLOONVERSIE,
  slotVan,
  type VastgesteldBesluit,
  type Vervolgkern,
} from './inkomensbesluit.js';
import type { Vervolg } from './vervolg.js';

// R-068 en R-070 Het besluit na een toekenning: terugvorderen, of daarvan afzien (docs/context/inkomen/regels.md; ADR-0047; V-I8, V-I18).
// - B-073 art. 58 lid 2 onder f 2° [F]: de gemeente KAN terugvorderen als de inwoner voor dezelfde bestemming daarna een vergoeding kreeg.
// - B-073 art. 58 lid 8 [F]: bij dringende redenen, waaronder onevenredige gevolgen, kan ze er geheel of deels van afzien.
// - B-007 art. 4:86 en 4:87 [F]: het besluit noemt het bedrag en de termijn, en betalen moet binnen zes weken na de bekendmaking.
// - Het besluit komt naast het eerste, dat niet verandert. De consulent weegt de gevolgen, en motiveert die weging altijd [P].
// - Deels afzien is een terugvordering met een lager bedrag. Geheel afzien is een eigen soort, met een brief en een bezwaarclausule [P] (J14).

/** Waarom er nu geen besluit over terugvorderen is voor te bereiden. */
export type Vervolgbelet =
  | 'geen toekenning'
  | 'vorig besluit nog niet bekendgemaakt'
  /** De inwoner heeft het geld van de toekenning nog niet, of niet meer (V-I23, punt 6). */
  | 'betaling niet uitgevoerd'
  | 'niets terug te vorderen'
  /** Er kwam een stuk binnen dat de consulent nog niet beoordeelde (V-I34). */
  | 'stuk nog niet beoordeeld';

/** Wat de consulent kiest: een bedrag, of null als de gemeente niets terugvordert. */
export interface Vervolgkeuze {
  readonly bedrag: Centen | null;
  /** De weging in vrije tekst over een inwoner: nooit in een log, nooit in de audit (R-072). */
  readonly motivering: string;
}

export type Vervolgbesluitfout = 'motivering te lang' | 'bedrag past niet';

export function vervolgbesluitfout(
  { bedrag, motivering }: Vervolgkeuze,
  /** Het meeste dat nu terug te vorderen is. */
  hoogstens: Centen,
): Vervolgbesluitfout | null {
  if (motivering.length > MAX_MOTIVERING) return 'motivering te lang';
  return bedrag !== null && (bedrag <= 0 || bedrag > hoogstens) ? 'bedrag past niet' : null;
}

export const vervolgkern = (bedrag: Centen | null, hoogstens: Centen): Vervolgkern =>
  bedrag === null ? { soort: 'afzien van terugvordering', hoogstens } : { soort: 'terugvordering', bedrag, hoogstens };

/** Het verschil in stappen, voor de brief. Elk bedrag komt uit `vervolgOp`; hier wordt niets uitgerekend. */
function legVerschilUit(vervolg: Vervolg): readonly Berekeningsstap[] {
  const stap = (tekst: string, bedrag: Centen) => ({ stap: tekst, uitkomst: formatteerBedrag(bedrag) });
  return [
    stap('Uw eigen bijdrage toen wij besloten', vervolg.eigenBijdrageToen),
    stap('Uw eigen bijdrage nu', vervolg.eigenBijdrageNu),
    stap('De bijstand die wij u toekenden', vervolg.toegekend),
    stap('De bijstand die bij uw eigen bijdrage van nu past', vervolg.bijstandNu),
    stap('Het verschil', vervolg.verschil),
    stap('Wat u van uw eigen bijdrage terugkreeg', vervolg.teruggekregen),
    ...(vervolg.eerderBesloten > 0 ? [stap('Daarover besloten wij al eerder', vervolg.eerderBesloten)] : []),
    stap('Het meeste dat wij nu kunnen terugvragen', vervolg.hoogstens),
  ];
}

const uitlegBij = (kern: Vervolgkern, eerste: Pick<VastgesteldBesluit, 'kenmerk' | 'dagtekening'>): string[] => [
  ...(kern.soort === 'terugvordering'
    ? [
        'U kreeg bijstand voor uw eigen bijdrage, en daarna kreeg u een deel van die eigen bijdrage terug. Dat deel kunnen wij terugvragen ' +
          '(Participatiewet, art. 58 lid 2 onder f).',
        `U betaalt ${formatteerBedrag(kern.bedrag)} binnen zes weken na de dag waarop dit besluit is bekendgemaakt (Algemene wet bestuursrecht, ` +
          'art. 4:87). Hoe u betaalt, hoort u apart van ons.',
      ]
    : ['U hoeft niets terug te betalen.']),
  `Ons besluit van ${formatteerLang(eerste.dagtekening)} met kenmerk ${eerste.kenmerk} blijft staan. Dit besluit komt ernaast.`,
];

export function schrijfVervolgbesluit(besluit: {
  readonly gemeente: string;
  readonly aanvraagdatum: Kalenderdatum;
  readonly kern: Vervolgkern;
  readonly motivering: string;
  readonly vervolg: Vervolg;
  readonly eerste: Pick<VastgesteldBesluit, 'kenmerk' | 'dagtekening'>;
  readonly ondertekening: Ondertekening;
}): Besluittekst {
  const { kern, aanvraagdatum } = besluit;
  const bijstand = `van de bijzondere bijstand die u kreeg op uw aanvraag van ${formatteerLang(aanvraagdatum)}`;
  return {
    sjabloonversie: SJABLOONVERSIE,
    aanvraagdatum,
    kern,
    besluit:
      kern.soort === 'terugvordering'
        ? `Wij vorderen ${formatteerBedrag(kern.bedrag)} terug ${bijstand}.`
        : `Wij vorderen niets terug ${bijstand}.`,
    motivering: besluit.motivering.trim(),
    afwijking: null,
    berekening: legVerschilUit(besluit.vervolg),
    uitleg: uitlegBij(kern, besluit.eerste),
    wettelijkVoorschrift: 'Participatiewet, art. 58 lid 2 onder f en lid 8',
    ...slotVan(besluit.gemeente, besluit.ondertekening),
  };
}

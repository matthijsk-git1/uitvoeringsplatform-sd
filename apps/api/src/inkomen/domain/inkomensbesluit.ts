import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Beoordelingsuitkomst } from './beoordeling.js';
import { type Berekeningsstap, legBerekeningUit } from './berekeningsuitleg.js';
import type { Bijstandsberekening } from './bijstandsberekening.js';
import { type Centen, formatteerBedrag } from './centen.js';

// R-068 Het besluit over bijzondere bijstand (docs/context/inkomen/regels.md; ADR-0047).
// - B-073 art. 35 lid 1 [F]: wie de kosten niet zelf kan dragen, heeft recht op bijstand. Een toekenning is om niet (art. 48 lid 1 [F]).
// - B-073 art. 35 lid 2 [F]: onder het drempelbedrag KAN de gemeente weigeren. Het systeem stelt voor, de consulent kiest (R-066).
// - B-007 art. 4:84 [F]: van het eigen beleid wijkt de gemeente af als dat voor deze inwoner onevenredig uitpakt. Hier: een hoger bedrag, met de reden.
// - B-007 art. 3:45, 3:46, 3:47 en 10:10 [F]: de rechtsmiddelen, de motivering, het wettelijk voorschrift en namens wie. Art. 6:7 [F]: zes weken bezwaar.
// - B-007 art. 4:87 [F]: betalen binnen zes weken na de bekendmaking.
// - Niemand besluit hier: het concept is een voorstel van de consulent, en een ander stelt het vast [P].
// `terugvordering` en `afzien van terugvordering` komen met het tweede besluit (stap I8).

/** De versie van de vaste tekst; ze gaat mee in het besluit. */
export const SJABLOONVERSIE = '2027-01';

/** Waarom de gemeente afwijst: een vraag van R-063 met nee, of wat uit de berekening volgt. */
export const AFWIJZINGSGRONDEN = [
  'kosten',
  'noodzaak',
  'omstandigheden',
  'te laat',
  'draagkracht',
  'drempelbedrag',
] as const;
export type Afwijzingsgrond = (typeof AFWIJZINGSGRONDEN)[number];

export const INKOMENSBESLUITSOORTEN = ['toekenning', 'afwijzing'] as const;

/** Wat er wordt besloten. */
export type Besluitkern =
  | { readonly soort: 'toekenning'; readonly bedrag: Centen }
  | { readonly soort: 'afwijzing'; readonly grond: Afwijzingsgrond };

/** Waarom er nog geen besluit is voor te bereiden. */
export type Voorstelreden = 'beoordeling niet klaar' | 'berekening nodig' | 'berekening verouderd';

/** Wat er uit de beoordeling en de berekening volgt. */
export type Besluitvoorstel =
  | { readonly soort: 'geen'; readonly reden: Voorstelreden }
  | (Besluitkern & {
      /** De kosten komen niet boven het drempelbedrag uit: de consulent kiest of de gemeente daarom weigert. */
      readonly drempelkeuze: boolean;
      /** Het hoogste bedrag waarmee de consulent van het beleid kan afwijken; null als dat hier niet kan. */
      readonly afwijkenTot: Centen | null;
    });

export function voorstelUit(
  uitkomst: Beoordelingsuitkomst | null,
  laatste: { readonly berekening: Bijstandsberekening; readonly verouderd: boolean } | null,
): Besluitvoorstel {
  if (uitkomst === null || uitkomst.uitkomst === 'onvolledig')
    return { soort: 'geen', reden: 'beoordeling niet klaar' };
  if (uitkomst.uitkomst === 'afwijzen') {
    const grond = uitkomst.wegens === 'uitzondering' ? 'te laat' : uitkomst.wegens;
    return { soort: 'afwijzing', grond, drempelkeuze: false, afwijkenTot: null };
  }
  if (laatste === null) return { soort: 'geen', reden: 'berekening nodig' };
  if (laatste.verouderd) return { soort: 'geen', reden: 'berekening verouderd' };
  const { bijstand, invoer, drempel } = laatste.berekening;
  const afwijkenTot = invoer.noodzakelijkeKosten > bijstand ? invoer.noodzakelijkeKosten : null;
  return bijstand === 0
    ? { soort: 'afwijzing', grond: 'draagkracht', drempelkeuze: false, afwijkenTot }
    : { soort: 'toekenning', bedrag: bijstand, drempelkeuze: drempel.uitkomst === 'weigeren kan', afwijkenTot };
}

/** Wat de consulent zelf bepaalt. De teksten zijn vrije tekst over een inwoner: nooit in een log, nooit in de audit (R-072). */
export interface Besluitkeuzes {
  readonly motivering: string;
  /** Null als er niets te kiezen is, of de consulent nog niet koos. */
  readonly weigertOmDrempel: boolean | null;
  readonly afwijking: { readonly bedrag: Centen; readonly reden: string } | null;
}

export const GEEN_KEUZES: Besluitkeuzes = { motivering: '', weigertOmDrempel: null, afwijking: null };

/** [P] Grenzen tegen misbruik, zoals bij Jeugd. */
export const MAX_MOTIVERING = 10_000;
export const MAX_AFWIJKREDEN = 2_000;

export type Besluitfout =
  | 'motivering te lang'
  | 'geen keuze over het drempelbedrag nodig'
  | 'afwijken past niet'
  | 'afwijkend bedrag past niet'
  | 'afwijken zonder reden'
  | 'reden voor afwijken te lang';

/** Waarom deze keuzes niet bij het voorstel passen, of null. Een concept mag nog onvolledig zijn. */
export function besluitfout(
  voorstel: Exclude<Besluitvoorstel, { readonly soort: 'geen' }>,
  { motivering, weigertOmDrempel, afwijking }: Besluitkeuzes,
): Besluitfout | null {
  if (motivering.length > MAX_MOTIVERING) return 'motivering te lang';
  if (weigertOmDrempel !== null && !voorstel.drempelkeuze) return 'geen keuze over het drempelbedrag nodig';
  if (afwijking === null) return null;
  if (voorstel.afwijkenTot === null || weigertOmDrempel === true) return 'afwijken past niet';
  const berekend = voorstel.soort === 'toekenning' ? voorstel.bedrag : 0;
  if (afwijking.bedrag <= berekend || afwijking.bedrag > voorstel.afwijkenTot) return 'afwijkend bedrag past niet';
  if (afwijking.reden.trim() === '') return 'afwijken zonder reden';
  return afwijking.reden.length > MAX_AFWIJKREDEN ? 'reden voor afwijken te lang' : null;
}

/** Wat het besluit wordt met deze keuzes, die bij het voorstel passen (`besluitfout`). */
export function kernVan(
  voorstel: Exclude<Besluitvoorstel, { readonly soort: 'geen' }>,
  { weigertOmDrempel, afwijking }: Besluitkeuzes,
): Besluitkern {
  if (weigertOmDrempel === true) return { soort: 'afwijzing', grond: 'drempelbedrag' };
  if (afwijking !== null) return { soort: 'toekenning', bedrag: afwijking.bedrag };
  return voorstel.soort === 'toekenning'
    ? { soort: 'toekenning', bedrag: voorstel.bedrag }
    : { soort: 'afwijzing', grond: voorstel.grond };
}

export const isZelfdeKern = (a: Besluitkern, b: Besluitkern): boolean =>
  a.soort === 'toekenning'
    ? b.soort === 'toekenning' && a.bedrag === b.bedrag
    : b.soort === 'afwijzing' && a.grond === b.grond;

export type Besluitdeel = 'motivering' | 'keuze over het drempelbedrag';

/** Wat er nog moet voordat aanbieden kan, in de volgorde van het scherm. */
export const ontbreektInBesluit = (voorstel: Besluitvoorstel, keuzes: Besluitkeuzes): readonly Besluitdeel[] => [
  ...(voorstel.soort !== 'geen' && voorstel.drempelkeuze && keuzes.weigertOmDrempel === null
    ? (['keuze over het drempelbedrag'] as const)
    : []),
  ...(keuzes.motivering.trim() === '' ? (['motivering'] as const) : []),
];

/** Namens wie de gemeente over bijstand besluit (B-007 art. 10:3 en 10:10); null wat niet is ingesteld. */
export interface Ondertekening {
  readonly functie: string | null;
  readonly mandaatbesluit: string | null;
}

/** Zonder allebei biedt niemand iets aan en stelt niemand iets vast. */
export const isIngesteld = (o: Ondertekening): boolean => o.functie !== null && o.mandaatbesluit !== null;

export const isZelfdeOndertekening = (a: Ondertekening, b: Ondertekening): boolean =>
  a.functie === b.functie && a.mandaatbesluit === b.mandaatbesluit;

export const BESLUITSTANDEN = [
  'geen concept',
  'concept',
  'wacht op vaststellen',
  'teruggestuurd',
  'vastgesteld, nog te versturen',
  'bekendgemaakt',
] as const;
export type Besluitstand = (typeof BESLUITSTANDEN)[number];

/** De stand volgt uit wat er is gebeurd en staat nergens (ADR-0029). */
export function standVanBesluit(verloop: {
  /** De laatste versie van het concept; 0 als er nog geen is. */
  readonly versie: number;
  /** Is precies die versie aangeboden, en is er daarna niets veranderd waar ze op rust? */
  readonly aangeboden: boolean;
  /** Stuurde de besluitvormer precies die versie terug? */
  readonly teruggestuurd: boolean;
  readonly vastgesteld: boolean;
  readonly bekendgemaakt: boolean;
}): Besluitstand {
  if (verloop.bekendgemaakt) return 'bekendgemaakt';
  if (verloop.vastgesteld) return 'vastgesteld, nog te versturen';
  if (verloop.versie === 0) return 'geen concept';
  // Ook als er daarna iets verandert: de consulent hoort waarom het terugkwam, tot hij een nieuwe versie opslaat.
  if (verloop.teruggestuurd) return 'teruggestuurd';
  return verloop.aangeboden ? 'wacht op vaststellen' : 'concept';
}

/** Waarom deze medewerker het besluit niet vaststelt of terugstuurt, of null: wie voorbereidde, besluit nooit zelf [P]. */
export const redenNietBesluiten = (medewerker: string, voorbereiders: readonly string[]): 'eigen zaak' | null =>
  voorbereiders.includes(medewerker) ? 'eigen zaak' : null;

/** [P] Grens tegen misbruik, zoals bij Jeugd. */
export const MAX_TERUGSTUURREDEN = 2_000;

/** Waarom het besluit nog niet goed is, in vrije tekst over een inwoner: nooit loggen, nooit in de audit (R-072). */
export function terugstuurfout(reden: string): 'geen reden' | 'reden te lang' | null {
  if (reden.trim() === '') return 'geen reden';
  return reden.length > MAX_TERUGSTUURREDEN ? 'reden te lang' : null;
}

const REDEN: Readonly<Record<Afwijzingsgrond, string>> = {
  kosten: 'omdat niet is gebleken dat u deze kosten heeft',
  noodzaak: 'omdat deze kosten in uw situatie niet noodzakelijk zijn',
  omstandigheden: 'omdat deze kosten niet voortkomen uit bijzondere omstandigheden',
  'te laat': 'omdat u te laat heeft aangevraagd en uw omstandigheden geen uitzondering vragen',
  draagkracht: 'omdat u deze kosten volgens de berekening zelf kunt betalen',
  drempelbedrag: 'omdat uw bijzondere kosten in twaalf maanden samen niet hoger zijn dan het drempelbedrag',
};

const VOORSCHRIFT: Readonly<Record<Afwijzingsgrond | 'toekenning', string>> = {
  toekenning: 'Participatiewet, art. 35 lid 1 en 48 lid 1',
  kosten: 'Participatiewet, art. 35 lid 1',
  noodzaak: 'Participatiewet, art. 35 lid 1',
  omstandigheden: 'Participatiewet, art. 35 lid 1',
  'te laat': 'Participatiewet, art. 35 lid 1 en 44',
  draagkracht: 'Participatiewet, art. 35 lid 1',
  drempelbedrag: 'Participatiewet, art. 35 lid 2',
};

/** De tekst van het besluit. Vastgesteld is ze een momentopname die nooit verandert. Zonder naam of ID van een medewerker. */
export interface Besluittekst {
  readonly sjabloonversie: string;
  readonly aanvraagdatum: Kalenderdatum;
  readonly kern: Besluitkern;
  /** De beslissing in één zin. */
  readonly besluit: string;
  readonly motivering: string;
  /** Waarom de gemeente van haar eigen regels afwijkt; null als ze dat niet doet. */
  readonly afwijking: string | null;
  /** De berekening in stappen; leeg als er niets is berekend. */
  readonly berekening: readonly Berekeningsstap[];
  /** Alinea's over betalen en wat de inwoner moet melden. */
  readonly uitleg: readonly string[];
  readonly wettelijkVoorschrift: string;
  readonly rechtsmiddelen: string;
  /** Null zolang de gemeente de ondertekening niet heeft ingesteld. */
  readonly namens: string | null;
  readonly mandaatbesluit: string | null;
}

export const BESLUITTEKST_VELDEN = [
  'sjabloonversie',
  'aanvraagdatum',
  'kern',
  'besluit',
  'motivering',
  'afwijking',
  'berekening',
  'uitleg',
  'wettelijkVoorschrift',
  'rechtsmiddelen',
  'namens',
  'mandaatbesluit',
] as const satisfies readonly (keyof Besluittekst)[];

export function schrijfBesluit(besluit: {
  /** De naam zoals ze in het besluit staat. */
  readonly gemeente: string;
  readonly aanvraagdatum: Kalenderdatum;
  readonly kern: Besluitkern;
  readonly keuzes: Besluitkeuzes;
  /** Null als er bij deze afwijzing niets is berekend. */
  readonly berekening: Bijstandsberekening | null;
  readonly ondertekening: Ondertekening;
}): Besluittekst {
  const { aanvraagdatum, kern, keuzes, berekening, ondertekening } = besluit;
  const college = `het college van burgemeester en wethouders van ${besluit.gemeente}`;
  const inleiding = `Op uw aanvraag van ${formatteerLang(aanvraagdatum)}`;
  const { functie, mandaatbesluit } = ondertekening;
  return {
    sjabloonversie: SJABLOONVERSIE,
    aanvraagdatum,
    kern,
    besluit:
      kern.soort === 'toekenning'
        ? `${inleiding} kennen wij u ${formatteerBedrag(kern.bedrag)} bijzondere bijstand toe, voor de eigen bijdrage voor uw advocaat.`
        : `${inleiding} geven wij u geen bijzondere bijstand voor de eigen bijdrage voor uw advocaat, ${REDEN[kern.grond]}.`,
    motivering: keuzes.motivering.trim(),
    afwijking: keuzes.afwijking?.reden.trim() ?? null,
    berekening:
      berekening === null
        ? []
        : legBerekeningUit(berekening, kern.soort === 'afwijzing' && kern.grond === 'drempelbedrag'),
    uitleg:
      kern.soort === 'toekenning'
        ? [
            'De bijstand is geen lening. Wij maken het bedrag binnen zes weken na de bekendmaking van dit besluit over naar de rekening die u ' +
              'heeft opgegeven (Algemene wet bestuursrecht, art. 4:87).',
            'Verandert de Raad voor Rechtsbijstand later iets aan uw eigen bijdrage, of krijgt u er iets van terug? Laat het ons dan weten. Wij kunnen dan ' +
              'een deel van de bijstand terugvragen (Participatiewet, art. 58).',
          ]
        : [],
    wettelijkVoorschrift: VOORSCHRIFT[kern.soort === 'toekenning' ? kern.soort : kern.grond],
    rechtsmiddelen: `U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij ${college} (Algemene wet bestuursrecht, art. 6:7 en 3:45).`,
    namens: functie === null ? null : `namens ${college}, ${functie}`,
    mandaatbesluit,
  };
}

/** Het kenmerk in de brief: het jaar en een nummer uit de reeks van de gemeente. De B houdt het uit elkaar met een zaaknummer [P]. */
export const besluitkenmerk = (dagtekening: Kalenderdatum, nummer: number): string =>
  `B-${dagtekening.slice(0, 4)}-${String(nummer).padStart(6, '0')}`;

/** Het vastgestelde besluit zoals het blijft: de tekst van het concept, met een kenmerk en de dag. */
export interface VastgesteldBesluit extends Besluittekst {
  readonly kenmerk: string;
  /** De dag van vaststellen in Nederlandse tijd. */
  readonly dagtekening: Kalenderdatum;
}

// R-050 De inrichting bekijken (docs/context/wmo-melding/regels.md; AUD-014, akkoord van Matthijs op 2026-12-24). Eigen productregel [P].

/** De onderdelen die de beheerder ziet, in de volgorde van het scherm. Teams en medewerkers staan bij R-023. */
export const ONDERDELEN = [
  'toets',
  'ondertekening',
  'melden',
  'afwijzen',
  'voorzieningen',
  'producten',
  'aanbieders',
  'bewaartermijnen',
  'inkomensbedragen',
  'verdeelregels',
  'signaalgrenzen',
] as const;

export type Onderdeel = (typeof ONDERDELEN)[number];

/** Een wijziging uit de geschiedenis van de inrichting (ADR-0051): in welke tabel, bij de instelling van de gemeente ook welk veld, en bij een controle welke. */
export interface Inrichtingswijziging {
  readonly tabel: string;
  readonly veld: string | null;
  readonly tijdstip: Date;
}

/** Waar elk onderdeel in de geschiedenis staat: een tabel, een veld van de instelling van de gemeente, of een van de controles. */
const PLEK: Readonly<Record<Onderdeel, readonly string[]>> = {
  // Sinds migratie 0117 (de ondertekening) en 0122 (de controles) een eigen tabel; de velden ervoor tellen mee voor wat er toen veranderde.
  toets: [
    'controle.toets',
    'controle.andere-vaststeller',
    'gemeente_instelling.toets',
    'gemeente_instelling.voorbereider_mag_vaststellen',
  ],
  ondertekening: [
    'ondertekening',
    'gemeente_instelling.functie',
    'gemeente_instelling.mandaatbesluit',
    'gemeente_instelling.jeugd_functie',
    'gemeente_instelling.jeugd_mandaatbesluit',
    'gemeente_instelling.inkomen_functie',
    'gemeente_instelling.inkomen_mandaatbesluit',
  ],
  melden: [
    'controle.alleen-voor-jezelf',
    'gemeente_instelling.melden_namens_ander',
    'gemeente_instelling.gemeentecode',
  ],
  // R-093 van jeugd: het artikel uit de verordening over eigen mogelijkheden.
  afwijzen: ['gemeente_instelling.jeugd_verordening_artikel'],
  voorzieningen: ['voorziening'],
  producten: ['voorziening_product', 'jeugdproduct'],
  aanbieders: ['aanbieder'],
  bewaartermijnen: ['bewaarcategorie'],
  inkomensbedragen: ['parameter'],
  verdeelregels: ['verdeelregel', 'verdeelregel_wijk'],
  signaalgrenzen: ['signaalgrens'],
};

/** Per onderdeel de laatste wijziging, of null als er sinds het begin van de geschiedenis niets veranderde. */
export function laatsteWijzigingen(
  wijzigingen: readonly Inrichtingswijziging[],
): Readonly<Record<Onderdeel, Date | null>> {
  const laatste = (onderdeel: Onderdeel): Date | null => {
    const tijden = wijzigingen
      .filter((w) => PLEK[onderdeel].includes(w.veld === null ? w.tabel : `${w.tabel}.${w.veld}`))
      .map((w) => w.tijdstip.getTime());
    return tijden.length === 0 ? null : new Date(Math.max(...tijden));
  };
  return Object.fromEntries(ONDERDELEN.map((o) => [o, laatste(o)])) as Record<Onderdeel, Date | null>;
}

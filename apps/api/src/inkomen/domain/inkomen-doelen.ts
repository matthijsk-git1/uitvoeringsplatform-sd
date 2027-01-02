import type { Doelomschrijving } from '../../autorisatie/domain/doelomschrijving.js';

// R-005 en R-072 De doelen van Inkomen, en welke rol ze mag gebruiken (docs/context/inkomen/regels.md; ADR-0042, optie 3A).

export const INKOMEN_DOELEN = [
  {
    code: 'bijstand aanvragen',
    domein: 'inkomen',
    grondslag: 'B-073, art. 41 lid 2 en 43 lid 1; B-007, art. 4:1',
    omschrijving: 'Een inwoner vraagt voor zichzelf bijzondere bijstand aan.',
  },
  {
    code: 'bijstand zaak volgen',
    domein: 'inkomen',
    grondslag: 'B-020, art. 15',
    omschrijving: 'Een inwoner ziet de eigen aanvragen bijzondere bijstand.',
  },
  {
    code: 'bijstand toestemming geven',
    domein: 'inkomen',
    grondslag: 'B-073, art. 43 lid 2',
    omschrijving: 'De partner stemt in met een aanvraag bijzondere bijstand waar die bij staat, of niet.',
  },
  {
    code: 'bijstandsaanvraag aannemen',
    domein: 'inkomen',
    grondslag: 'B-073, art. 41 lid 2 en 43 lid 1; B-007, art. 4:1',
    omschrijving: 'De inkomensconsulent voert een aanvraag bijzondere bijstand in die op papier binnenkwam.',
  },
  {
    // Een eigen doel, omdat de rol in "Wie zag mijn gegevens" uit het doel volgt (ADR-0036).
    code: 'bijstandsaanvraag aannemen als teamleider',
    domein: 'inkomen',
    grondslag: 'B-073, art. 41 lid 2 en 43 lid 1; B-007, art. 4:1',
    omschrijving: 'De inkomensteamleider voert een aanvraag bijzondere bijstand in die op papier binnenkwam.',
  },
  {
    code: 'bijstand beoordelen',
    domein: 'inkomen',
    grondslag: 'B-073, art. 35 lid 1',
    omschrijving: 'De inkomensconsulent behandelt een aanvraag bijzondere bijstand die aan hem is toegewezen.',
  },
  {
    code: 'inkomen werk verdelen',
    domein: 'inkomen',
    // [Q] Zelfde open vraag als bij `werk verdelen` van de Wmo: onder welke grondslag het verdelen valt.
    grondslag: 'Eigen productregel (R-072 van inkomen; IB3)',
    omschrijving: 'De inkomensteamleider ziet de aanvragen van het eigen team zonder de inhoud, en wijst ze toe.',
  },
  {
    code: 'inkomensbesluit nemen',
    domein: 'inkomen',
    grondslag: 'B-007, art. 3:41, 3:46 en 10:3; B-073, art. 35',
    omschrijving: 'De inkomensbesluitvormer stelt een aangeboden besluit vast of stuurt het terug.',
  },
  {
    code: 'bijstand betalen',
    domein: 'inkomen',
    grondslag: 'B-007, art. 4:87 en 4:89',
    omschrijving:
      'De uitkeringsadministrateur geeft een betaalopdracht vrij, en ziet daarvan alleen de naam, het rekeningnummer, het bedrag en het kenmerk. Het systeem biedt haar daarna aan het financiële systeem aan.',
  },
  {
    code: 'bewaartermijn inkomen bewaken',
    domein: 'inkomen',
    // [A] Een eigen lezing, zoals bij `bewaartermijn bewaken` van de Wmo (ADR-0041, optie 2A).
    grondslag: 'B-022, art. 5.3; B-052, 8.1, 8.2 en 8.4.1',
    omschrijving:
      'Controleren welke gesloten dossiers bijzondere bijstand voorbij hun bewaartermijn zijn, en ze vernietigen; zonder de inhoud.',
  },
  {
    code: 'berekeningen narekenen',
    domein: 'inkomen',
    grondslag: 'Eigen productregel (R-067 van inkomen; ADR-0048, derde aanvulling 2026-12-26)',
    omschrijving:
      'Het systeem rekent elke bewaarde berekening opnieuw uit en meldt welke nu iets anders geeft, zonder bedrag.',
  },
] as const satisfies readonly Doelomschrijving[];

type InkomenDoel = (typeof INKOMEN_DOELEN)[number]['code'];

/** De doelen van Inkomen per rol. */
export const INKOMEN_DOELEN_PER_ROL = {
  inwoner: ['bijstand aanvragen', 'bijstand zaak volgen', 'bijstand toestemming geven'],
  inkomensconsulent: ['bijstand beoordelen', 'bijstandsaanvraag aannemen'],
  inkomensteamleider: [
    'inkomen werk verdelen',
    'bewaartermijn inkomen bewaken',
    'bijstandsaanvraag aannemen als teamleider',
  ],
  inkomensbesluitvormer: ['inkomensbesluit nemen'],
  uitkeringsadministrateur: ['bijstand betalen'],
  /** De beheerrol: het commando dat vernietigt (ADR-0041, aanvulling 2026-12-27). */
  beheer: ['bewaartermijn inkomen bewaken'],
  systeem: ['berekeningen narekenen', 'bijstand betalen'],
} as const satisfies Readonly<Record<string, readonly InkomenDoel[]>>;

import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import { OngeldigBericht } from '../../berichtenverkeer/application/berichtenformaat.js';
import type { Toewijzingsbericht } from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import type { Berichtenformaat } from './berichtenformaat.js';
import { AanvraagAanvullen } from './aanvullen.js';
import { BeschikkingPerPost } from './beschikking-per-post.js';
import { type BeschikkingVoorDeConsulent, BeschikkingVoorbereiden } from './beschikking-voorbereiden.js';
import { Besluiten } from './besluiten.js';
import { GeheugenAanvraagopslag } from './geheugen-aanvraagopslag.testhulp.js';
import { ReactieEnUitstel } from './reactie-en-uitstel.js';
import { ToewijzingBijBekendmaken } from './toewijzing-bij-bekendmaken.js';
import { BeschikkingVaststellen } from './vaststellen.js';

// De zaak waarmee de tests van het vaststellen en van een besluit per post beginnen.
export const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
export const FATIMA = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
export const TARA = { id: 'T-1', gemeente: vlietdorp, rollen: ['teamleider', 'toetser', 'besluitvormer'] };
export const ALLEEN_TOETSER = { id: 'T-2', gemeente: vlietdorp, rollen: ['toetser'] };
export const ALLEEN_TEAMLEIDER = { id: 'T-3', gemeente: vlietdorp, rollen: ['teamleider'] };
/** 2027-02-15 om 11:00 Nederlandse tijd (GC-151). */
/** De versie van het programma in GC-250. */
export const PROGRAMMAVERSIE = '2027.02-proef';
export const BEKENDMAKEN = '2027-02-15T10:00:00.000Z';
export const MOTIVERING =
  'Synthetische motivering: uit het onderzoek volgt dat ondersteuning bij het huishouden nodig is.';
export const CONCEPT = {
  motivering: MOTIVERING,
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
};

/** Een afwijzing die meteen kan worden aangeboden (GC-305). */
export const AFWIJZING = {
  uitkomst: 'afwijzing',
  motivering: 'Synthetische motivering: de dochter van de cliënt houdt het huis schoon en blijft dat doen.',
  afwijzing: { gronden: ['eigen mogelijkheden'], steuntOpAfwijkendeGegevens: false },
};

/** Kees zoals de gesimuleerde BRP hem geeft (ADR-0025); hier een eigen tabel, want deze laag kent geen adapter. */
const KEES_IN_DE_BRP: BrpPersoon = {
  voornamen: 'Kees',
  achternaam: 'de Hoop',
  voorvoegsel: 'de',
  geslachtsnaam: 'Hoop',
  geslacht: 'man',
  geboortedatum: '1967-04-19',
  straat: 'Groenewegje',
  huisnummer: '135',
  huisnummerGetal: 135,
  postcode: '2515LR',
  woonplaats: "'s-Gravenhage",
};
export const KEES = { ...KEES_IN_DE_BRP, bsn: TESTBSN_A };
/** Voor een test die niet over de toewijzing gaat: het bericht aan de aanbieder past altijd. */
export const BERICHT_PAST: Pick<ToewijzingBijBekendmaken, 'toets'> = {
  toets: async () => ({
    kan: {
      product: { aanbieder: 'AB-1', agbCode: '01000001', categorie: '01', code: '01A01' },
      gemeentecode: '0518',
      cliënt: undefined,
    },
  }),
};
export const TOEWIJZEN = 'ketenverzender: toewijzen toewijzing TW-1 (levering door aanbieder)';

export function opzet(toets: 'altijd' | 'nooit' = 'altijd') {
  const opslag = new GeheugenAanvraagopslag();
  opslag.bsns.set('P-1', KEES.bsn);
  const formaat = {
    weiger: false as boolean,
    gemaakt: [] as Toewijzingsbericht[],
    maakToewijzingsbericht(bericht: Toewijzingsbericht): string {
      if (this.weiger) throw new OngeldigBericht('toewijzingsbericht', [{ element: 'Straatnaam', fout: 'te lang' }]);
      this.gemaakt.push(bericht);
      return JSON.stringify(bericht);
    },
    leesRetourbericht(): never {
      throw new Error('niet in deze test');
    },
  } satisfies Berichtenformaat & { weiger: boolean; gemaakt: Toewijzingsbericht[] };
  const brp: { personen: Record<string, Record<string, BrpPersoon>> } = {
    personen: { vlietdorp: { [KEES.bsn]: KEES_IN_DE_BRP } },
  };
  let teller = 0;
  opslag.instelling = {
    toets,
    functie: 'teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
    gemeentecode: '0518',
    voorbereiderMagVaststellen: false,
  };
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2027-01-11',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
      eersteVerstrekking: '2027-02-01T09:00:00.000Z',
    },
  ];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.instemmingen.add('P-1');
  opslag.personen.set('P-1', { voornamen: 'Kees', achternaam: 'de Hoop', geboortedatum: '1967-04-19' });
  opslag.aanvragen = [
    {
      id: 'A-1',
      melding: 'M-1',
      voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
      aanvraagdatum: kalenderdatum('2027-02-08'),
      weg: 'portaal',
      ontvangenOp: '2027-02-08T09:15:00.000Z',
      geregistreerdOp: null,
      geregistreerdDoor: null,
    },
  ];
  opslag.verslagen.set('M-1', { verslag: 'V-1', versie: 1, verstrektOp: '2027-02-01T09:00:00.000Z', onderwerpen: [] });
  const klok = { nu: '2027-02-09T09:00:00.000Z' };
  // Het eerste ID is dat van het bericht voor de cliënt (BER-2), daarna TW-1 (de toewijzing) en UB-1 (het bericht).
  const nieuwId = () => ['BER-2', 'TW-1', 'UB-1'][teller++] ?? `ID-${teller}`;
  const bron = { bevraag: async (gemeente: string, bsn: string) => brp.personen[gemeente]?.[bsn] };
  return {
    opslag,
    klok,
    formaat,
    brp,
    voorbereiden: new BeschikkingVoorbereiden(
      opslag,
      () => klok.nu,
      new ToewijzingBijBekendmaken(nieuwId, bron, formaat),
    ),
    besluiten: new Besluiten(opslag, () => klok.nu),
    vaststellen: new BeschikkingVaststellen(opslag, () => klok.nu, nieuwId, PROGRAMMAVERSIE, bron, formaat),
    reactieEnUitstel: new ReactieEnUitstel(
      opslag,
      () => klok.nu,
      () => 'BER-R',
    ),
    aanvullen: new AanvraagAanvullen(
      opslag,
      () => klok.nu,
      () => 'BER-A',
    ),
    perPost: new BeschikkingPerPost(opslag, () => klok.nu, nieuwId, bron, formaat),
    audit: () =>
      opslag.audit.map(
        (a) => `${a.regel.actor}: ${a.regel.handeling} ${a.regel.objecttype} ${a.regel.objectId} (${a.regel.doel})`,
      ),
    /** De auditregels als velden, voor de tests met een GC-nummer: die noemen elke verwachte waarde letterlijk. */
    regels: () => opslag.audit.map((a) => a.regel),
  };
}

export const fout = async (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => undefined,
    (f: unknown) => f,
  );

/** Fatima biedt versie 1 aan en (waar de gemeente toetst) Tara keurt goed; daarna is het de dag van bekendmaken. */
export async function klaarVoorVaststellen(o: ReturnType<typeof opzet>, concept: object = CONCEPT) {
  await o.voorbereiden.opslaan(FATIMA, 'M-1', concept, null);
  await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });
  if (o.opslag.instelling?.toets === 'altijd')
    await o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', { versie: 1, verslagversie: 1 });
  o.opslag.audit = [];
  o.klok.nu = BEKENDMAKEN;
}

/** Zonder instemming met het portaal stelde Tara op 15 februari 2027 vast: de brief moet nog op de post. */
export async function vastgesteldVoorDePost(o: ReturnType<typeof opzet>, concept: object = CONCEPT) {
  await klaarVoorVaststellen(o, concept);
  o.opslag.instemmingen.clear();
  await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });
  o.opslag.audit = [];
}

type MetAanvraag = Extract<BeschikkingVoorDeConsulent, { readonly stand: unknown }>;
/** Wat de consulent ziet; de melding van deze zaak heeft altijd een aanvraag. */
export function metAanvraag(gezien: BeschikkingVoorDeConsulent): MetAanvraag {
  if (gezien.aanvraag === null) throw new Error('geen aanvraag bij de melding');
  return gezien;
}
export const zoalsFatimaHetZiet = async (o: ReturnType<typeof opzet>): Promise<MetAanvraag> =>
  metAanvraag(await o.voorbereiden.inzien(FATIMA, 'M-1'));

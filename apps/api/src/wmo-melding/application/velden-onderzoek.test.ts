import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { DOCUMENT_VELDEN, DocumentenBekijken } from './documenten-consulent.js';
import { GeheugenDocumentopslag } from './geheugen-documentopslag.testhulp.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { MELDING_DETAIL_VELDEN, MeldingInzien } from './melding-inzien.js';
import type { MeldingGegevens } from './poorten.js';
import { CONCEPT_VELDEN, ConceptInzien } from './verslag-opstellen.js';
import type { Verslagopslag } from './verslagopslag.js';
import { VERSCHILLEN_VELDEN, VersieVerschillenInzien } from './versie-verschillen.js';
import { EIGEN_WERKVOORRAAD_VELDEN, WerkvoorraadBekijken } from './werkvoorraad-bekijken.js';
import { WERKVOORRAAD_VELDEN } from './werkvoorraad-regel.js';
import { ZAAKKOP_VELDEN } from './zaakkop.js';

// ADR-0024 P6 voor het doel `onderzoek` (issue #311 punt 1; aanvulling 2026-12-03): per antwoord liggen de velden vast,
// ook genest, en de use case kiest ze zelf. Een opslag die per ongeluk meer meegeeft (naam, BSN, adres van de cliënt),
// geeft niets daarvan door. Synthetische gegevens [A]; de BSN is een gereserveerd testnummer.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const peildatum = kalenderdatum('2026-10-21');

const EXTRA = {
  naam: 'Synthetisch: Kees de Hoop',
  bsn: TESTBSN_A,
  adres: 'Synthetisch: Voorbeeldstraat 1, Vlietdorp',
};
const WAARDEN = Object.values(EXTRA);

/** R-052: naam en geboortedatum van de cliënt mogen wel, en alleen die. */
const CLIËNT = { voornamen: 'Kees', achternaam: 'de Hoop', geboortedatum: '1967-04-19', ...EXTRA };
const cliënt = { naam: 'Kees de Hoop', geboortedatum: '1967-04-19' };

const sleutels = (o: object | null | undefined): string[] => Object.keys(o ?? {}).sort();
const gesorteerd = (lijst: readonly string[]): string[] => [...lijst].sort();

function geenExtra(antwoord: unknown): void {
  const tekst = JSON.stringify(antwoord);
  for (const waarde of WAARDEN) expect(tekst).not.toContain(waarde);
}

describe('ADR-0024 P6: de velden per antwoord van het doel onderzoek', () => {
  it('werkvoorraad en detail: alleen de vaste velden, ook in het onderzoek en de taken', async () => {
    const melding = {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-10-19',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
      cliënt: EXTRA,
      ...EXTRA,
    } as MeldingGegevens;
    const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
    const lezer = {
      signaalgrenzen: async () => [],
      toegewezenAan: async () => [melding],
      haal: async (_g: GemeenteId, id: string) => (id === 'M-1' ? melding : undefined),
      bijTeams: async () => [melding],
    };
    const schrijver = {
      schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
    };
    const inhoud = {
      inhoud: async () => ({
        cliënt: CLIËNT,
        reactietijden: [
          { versie: 1, tijdstip: '2026-10-21T22:15:00Z', ...EXTRA },
          { versie: 1, tijdstip: '2026-10-20T22:15:00Z', ...EXTRA },
          { versie: 2, tijdstip: '2026-10-21T16:00:00Z', ...EXTRA },
          { versie: 1, tijdstip: '2026-10-20T14:00:00Z', ...EXTRA },
        ],
        correctietijden: [
          { ingediendOp: '2026-10-20T16:00:00Z', afgehandeldOp: '2026-10-20T23:00:00Z', ...EXTRA },
          { ingediendOp: '2026-10-21T18:00:00Z', afgehandeldOp: '2026-10-21T22:00:00Z', ...EXTRA },
          { ingediendOp: '2026-10-22T09:00:00Z', afgehandeldOp: null, ...EXTRA },
        ],
        documenttijden: [
          { toegevoegdOp: '2026-10-19T22:15:00Z', vrijgegevenOp: '2026-10-20T22:30:00Z', ...EXTRA },
          { toegevoegdOp: '2026-10-20T10:00:00Z', vrijgegevenOp: '2026-10-21T22:05:00Z', ...EXTRA },
          { toegevoegdOp: '2026-10-22T11:00:00Z', vrijgegevenOp: null, ...EXTRA },
        ],
        hulpvraag: 'Synthetische hulpvraag',
        eersteVerstrekking: '2026-10-20T09:00:00.000Z',
        toewijzingen: [{ ...EXTRA, consulent: 'C-20', naam: 'Synthetische Collega' }],
        taken: [
          { id: 'T-1', soort: 'correctieverzoek' as const, correctieverzoek: 'CV-1', afgehandeld: null, ...EXTRA },
          // Van een mogelijke dubbele persoon alleen dat de taak er is (besluit 4): dezelfde velden, niets erbij.
          {
            id: 'T-2',
            soort: 'mogelijke dubbele persoon' as const,
            correctieverzoek: null,
            afgehandeld: null,
            ...EXTRA,
          },
        ],
        ...EXTRA,
      }),
    };

    const werkvoorraad = await new WerkvoorraadBekijken(lezer, schrijver, () => peildatum).voor(C15, peildatum);
    const detail = await new MeldingInzien(lezer, schrijver, () => peildatum, inhoud).inzien(C15, 'M-1', peildatum);

    expect(werkvoorraad.meldingen).toHaveLength(1);
    for (const regel of werkvoorraad.meldingen) expect(sleutels(regel)).toEqual(gesorteerd(EIGEN_WERKVOORRAAD_VELDEN));
    const terug = await new WerkvoorraadBekijken(
      {
        ...lezer,
        signaalgrenzen: async () => [],
        toegewezenAan: async () => [
          { ...melding, openTaken: ['besluit teruggestuurd'], reden: 'privé' } as MeldingGegevens,
        ],
      },
      schrijver,
      () => peildatum,
    ).voor(C15);
    expect(sleutels(terug.meldingen[0] ?? {})).toEqual(gesorteerd(EIGEN_WERKVOORRAAD_VELDEN));
    expect(terug.meldingen[0]).toMatchObject({ wachtOp: 'consulent', taken: ['besluit teruggestuurd'] });
    expect(EIGEN_WERKVOORRAAD_VELDEN).toEqual([...WERKVOORRAAD_VELDEN, 'wachtOp', 'taken']);
    expect(sleutels(detail)).toEqual(gesorteerd(MELDING_DETAIL_VELDEN.melding));
    expect(detail.cliënt).toEqual(cliënt);
    // Van de vorige consulent alleen de naam, niet het interne ID (R-010, AUD-067).
    expect(detail.vorigeConsulent).toEqual({ naam: 'Synthetische Collega' });
    // R-015: alleen de laatste reactie per versie tot en met de Nederlandse peildag.
    expect(detail.verslagmomenten).toEqual([
      { dag: '2026-10-20', soort: 'correctieverzoek' },
      { dag: '2026-10-21', soort: 'afhandeling' },
      { dag: '2026-10-21', soort: 'correctieverzoek' },
      { dag: '2026-10-21', soort: 'reactie' },
      { dag: '2026-10-21', soort: 'reactie' },
    ]);
    expect(detail.documentmomenten).toEqual([
      { dag: '2026-10-20', soort: 'toegevoegd' },
      { dag: '2026-10-20', soort: 'toegevoegd' },
      { dag: '2026-10-21', soort: 'vrijgegeven' },
    ]);
    expect(sleutels(detail.onderzoek)).toEqual(gesorteerd(MELDING_DETAIL_VELDEN.onderzoek));
    expect(detail.taken.map((t) => t.soort)).toEqual(['correctieverzoek', 'mogelijke dubbele persoon']);
    for (const taak of detail.taken) expect(sleutels(taak)).toEqual(gesorteerd(MELDING_DETAIL_VELDEN.taak));
    geenExtra(werkvoorraad);
    geenExtra(detail);

    expect(gesorteerd(WERKVOORRAAD_VELDEN)).toEqual(
      gesorteerd([
        'id',
        'zaaknummer',
        'meldingsdatum',
        'status',
        'termijn',
        'einddatum',
        'termijnstatus',
        'resterendeDagen',
        'uitleg',
      ]),
    );
    expect(MELDING_DETAIL_VELDEN).toEqual({
      melding: [
        ...WERKVOORRAAD_VELDEN,
        'cliënt',
        'hulpvraag',
        'eindeOnderzoekstermijn',
        'aanvraagdatum',
        'documentmomenten',
        'verslagmomenten',
        'onderzoek',
        'vorigeConsulent',
        'taken',
        'einde',
        'verslagVerouderd',
      ],
      cliënt: ['naam', 'geboortedatum'],
      documentmoment: ['dag', 'soort'],
      verslagmoment: ['dag', 'soort'],
      onderzoek: ['uitgevoerdOp', 'dag', 'binnenTermijn'],
      vorigeConsulent: ['naam'],
      einde: ['soort', 'op'],
      taak: ['id', 'soort', 'correctieverzoek', 'retourbericht', 'status', 'eigenaar'],
    });
  });

  it('het concept: alleen de vaste velden in het concept, de onderwerpen, de versies, de reactie en de correcties', async () => {
    const onderwerpen: Onderwerp[] = LETTERS.map((letter) => ({
      letter,
      inhoud: `Synthetisch: onderwerp ${letter}`,
      nietVanToepassingReden: null,
      herkomst: 'gesprek 2026-10-19',
      ...EXTRA,
    }));
    const opslag = new LekkendeVerslagopslag();
    opslag.meldingen = [
      {
        id: 'M-1',
        zaaknummer: '2027-000001',
        meldingsdatum: '2026-09-28',
        toegewezenAan: 'C-15',
        status: 'in behandeling',
        team: 'T-V1',
      },
    ];
    opslag.cliënten.set('M-1', 'P-1');
    opslag.personen.set('P-1', CLIËNT);
    opslag.zetConcept('M-1', 'V-1', onderwerpen);
    opslag.versies.set('V-1', [
      { versie: 1, verstrektOp: '2026-10-20T09:00:00.000Z', verstrektAan: 'P-1', onderwerpen },
      { versie: 2, verstrektOp: '2026-10-22T09:00:00.000Z', verstrektAan: 'P-1', onderwerpen },
    ]);
    opslag.reacties.push({
      verslag: 'V-1',
      versie: 1,
      persoon: 'P-1',
      reactie: {
        verslag: 'klopt niet',
        oplossing: 'niet opgegeven',
        aanvraag: 'niet opgegeven',
        tijdstip: 'x',
        ...EXTRA,
      },
    });
    opslag.correctieverzoeken.push({
      id: 'CV-1',
      verslag: 'V-1',
      versie: 1,
      persoon: 'P-1',
      tekst: 'Synthetisch: graag aanpassen',
      ingediendOp: '2026-10-21T09:00:00.000Z',
      afhandeling: null,
      ...EXTRA,
    });

    const concept = await new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')).inzien(C15, 'M-1');

    expect(sleutels(concept)).toEqual(gesorteerd([...CONCEPT_VELDEN.concept, 'zaakkop']));
    expect(sleutels(concept.zaakkop)).toEqual(gesorteerd(ZAAKKOP_VELDEN));
    expect(concept.cliënt).toEqual(cliënt);
    expect(concept.onderwerpen).toHaveLength(7);
    for (const o of concept.onderwerpen) expect(sleutels(o)).toEqual(gesorteerd(CONCEPT_VELDEN.onderwerp));
    expect(concept.versies).toHaveLength(2);
    for (const v of concept.versies) expect(sleutels(v)).toEqual(gesorteerd(CONCEPT_VELDEN.versie));
    const [eerste] = concept.versies;
    expect(sleutels(eerste?.reactie)).toEqual(gesorteerd(CONCEPT_VELDEN.reactie));
    expect(eerste?.correctieverzoeken).toHaveLength(1);
    for (const c of eerste?.correctieverzoeken ?? []) expect(sleutels(c)).toEqual(gesorteerd(CONCEPT_VELDEN.correctie));
    geenExtra(concept);

    expect(CONCEPT_VELDEN).toEqual({
      concept: [
        'melding',
        'zaaknummer',
        'cliënt',
        'verslag',
        'status',
        'conceptversie',
        'bijgewerkt',
        'onderwerpen',
        'versies',
      ],
      cliënt: ['naam', 'geboortedatum'],
      onderwerp: ['letter', 'wettekst', 'stand', 'inhoud', 'nietVanToepassingReden', 'herkomst'],
      versie: ['versie', 'verstrektOp', 'verstrektAan', 'reactie', 'correctieverzoeken', 'status'],
      reactie: ['verslag', 'oplossing', 'aanvraag', 'tijdstip'],
      correctie: ['id', 'tekst', 'ingediendOp', 'status', 'uitleg', 'nieuweVersie'],
    });
  });

  it('de verschillen tussen versies: alleen de vaste velden, ook per onderwerp en in de inhoud (#273)', async () => {
    const onderwerpen = (a: string): Onderwerp[] =>
      LETTERS.map((letter) => ({
        letter,
        inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
        nietVanToepassingReden: null,
        herkomst: 'gesprek 2026-10-19',
        ...EXTRA,
      }));
    const opslag = new LekkendeVerslagopslag();
    opslag.meldingen = [
      {
        id: 'M-1',
        zaaknummer: '2027-000001',
        meldingsdatum: '2026-09-28',
        toegewezenAan: 'C-15',
        status: 'in behandeling',
        team: 'T-V1',
      },
    ];
    opslag.zetConcept('M-1', 'V-1', onderwerpen('Synthetisch: woont samen'));
    opslag.versies.set('V-1', [
      {
        versie: 1,
        verstrektOp: '2026-10-20T09:00:00.000Z',
        verstrektAan: 'P-1',
        onderwerpen: onderwerpen('Synthetisch: woont alleen'),
      },
      {
        versie: 2,
        verstrektOp: '2026-10-22T09:00:00.000Z',
        verstrektAan: 'P-1',
        onderwerpen: onderwerpen('Synthetisch: woont samen'),
      },
    ]);

    const verschillen = await new VersieVerschillenInzien(opslag).inzien(C15, 'M-1', 2);

    expect(sleutels(verschillen)).toEqual(gesorteerd(VERSCHILLEN_VELDEN.verschillen));
    expect(verschillen.onderwerpen).toHaveLength(7);
    for (const o of verschillen.onderwerpen) {
      if (o.stand === 'ongewijzigd') {
        expect(sleutels(o)).toEqual(gesorteerd(VERSCHILLEN_VELDEN.ongewijzigd));
      } else {
        expect(sleutels(o)).toEqual(gesorteerd(VERSCHILLEN_VELDEN.gewijzigd));
        expect(sleutels(o.vorige)).toEqual(gesorteerd(VERSCHILLEN_VELDEN.inhoud));
        expect(sleutels(o.nieuwe)).toEqual(gesorteerd(VERSCHILLEN_VELDEN.inhoud));
      }
    }
    expect(verschillen.onderwerpen.filter((o) => o.stand === 'gewijzigd')).toHaveLength(1);
    geenExtra(verschillen);

    expect(VERSCHILLEN_VELDEN).toEqual({
      verschillen: ['verslag', 'versie', 'vorigeVersie', 'onderwerpen'],
      ongewijzigd: ['letter', 'stand'],
      gewijzigd: ['letter', 'stand', 'vorige', 'nieuwe'],
      inhoud: ['inhoud', 'nietVanToepassingReden', 'herkomst'],
    });
  });

  it('de documenten: alleen de vaste velden, niet de sleutel in de objectopslag, de hash of wie toevoegde of vrijgaf', async () => {
    const opslag = new GeheugenDocumentopslag();
    opslag.betrokkenheden.push({ melding: 'M-1', persoon: 'P-1', rol: 'cliënt' });
    opslag.personen.set('P-1', CLIËNT);
    opslag.meldingen = [
      {
        id: 'M-1',
        zaaknummer: '2027-000001',
        meldingsdatum: '2026-09-28',
        toegewezenAan: 'C-15',
        status: 'in behandeling',
        team: 'T-V1',
      },
    ];
    opslag.documenten.push({
      id: 'DOC-1',
      melding: 'M-1',
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'traplift',
      mediatype: 'application/pdf',
      grootte: 10,
      sha256: 'synthetische-hash',
      objectsleutel: 'synthetische-objectsleutel',
      objectversie: 'synthetische-objectversie',
      toegevoegdOp: '2026-10-19T10:00:00.000Z',
      toegevoegdDoor: 'C-15',
      vrijgegeven: { door: 'C-15', tijdstip: '2026-10-19T11:00:00.000Z' },
      ...EXTRA,
    } as (typeof opslag.documenten)[number]);

    const { documenten: lijst, ...kop } = await new DocumentenBekijken(opslag, opslag, () =>
      kalenderdatum('2027-01-20'),
    ).lijst(C15, 'M-1');

    expect(sleutels(kop.zaakkop)).toEqual(gesorteerd(ZAAKKOP_VELDEN));
    expect(ZAAKKOP_VELDEN).toEqual(['status', 'termijn', 'termijnstatus', 'resterendeDagen']);
    expect(kop).toEqual({ zaaknummer: '2027-000001', cliënt, zaakkop: kop.zaakkop });

    expect(lijst).toHaveLength(1);
    for (const d of lijst) expect(sleutels(d)).toEqual(gesorteerd(DOCUMENT_VELDEN));
    geenExtra(lijst);
    expect(JSON.stringify(lijst)).not.toMatch(/synthetische-(hash|objectsleutel|objectversie)/);
    expect(gesorteerd(DOCUMENT_VELDEN)).toEqual(
      gesorteerd([
        'id',
        'melding',
        'soort',
        'herkomst',
        'onderwerp',
        'mediatype',
        'grootte',
        'toegevoegdOp',
        'zichtbaarVoorDeInwoner',
      ]),
    );
  });
});

/**
 * Een verslagopslag die bij elke versie, reactie, elk correctieverzoek en elk concept extra persoonsgegevens meegeeft,
 * zoals een adapter met een te brede select zou doen.
 */
class LekkendeVerslagopslag extends GeheugenVerslagopslag {
  override async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T> {
    return super.binnen(gemeente, (opslag) =>
      werk({
        ...opslag,
        versies: async (verslag) => (await opslag.versies(verslag)).map((v) => ({ ...v, ...EXTRA })),
        laatsteReactie: async (verslag, versie) => {
          const reactie = await opslag.laatsteReactie(verslag, versie);
          return reactie === undefined ? undefined : { ...reactie, ...EXTRA };
        },
        correctieverzoeken: async (verslag) =>
          (await opslag.correctieverzoeken(verslag)).map((c) => ({ ...c, ...EXTRA })),
        concept: async (verslag) => {
          const concept = await opslag.concept(verslag);
          return concept === undefined ? undefined : { ...concept, ...EXTRA };
        },
      }),
    );
  }
}

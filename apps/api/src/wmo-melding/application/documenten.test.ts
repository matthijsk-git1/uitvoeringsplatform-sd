import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { AlVrijgegeven, DocumentenBekijken, DocumentToevoegen, DocumentVrijgeven } from './documenten-consulent.js';
import { GeheugenDocumentopslag } from './geheugen-documentopslag.testhulp.js';
import { InvoerMetReden } from './melding-herverdelen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// Golden case GC-067 en randgevallen bij documenten voor de consulent (R-018; besluiten-briefing-d.md punt
// 7 en 11; ADR-0030). Gemeente Vlietdorp; ID's synthetisch [A]. M-1 is van P-1, toegewezen aan C-15,
// status in behandeling; M-2 is toegewezen aan C-15 en heeft geen documenten.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C99 = { id: 'C-99', gemeente: vlietdorp, rollen: ['consulent'] };
const pdf = new TextEncoder().encode('%PDF-1.7 synthetische offerte voor een traplift');

function opzet(ids: string[] = ['DOC-1', 'DOC-2', 'DOC-3']) {
  const opslag = new GeheugenDocumentopslag();
  // Schrijven zonder lock op de melding is een fout (ADR-0033).
  opslag.eisLock = true;
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-09-28',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
    {
      id: 'M-2',
      zaaknummer: '2027-000002',
      meldingsdatum: '2026-09-28',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
  ];
  const volgende = [...ids];
  const nu = () => '2026-10-19T10:00:00.000Z';
  return {
    opslag,
    toevoegen: new DocumentToevoegen(opslag, opslag, nu, () => volgende.shift() ?? 'DOC-X'),
    bekijken: new DocumentenBekijken(opslag, opslag, () => kalenderdatum('2027-01-20')),
    vrijgeven: new DocumentVrijgeven(opslag, nu),
  };
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

const regels = (opslag: GeheugenDocumentopslag) => opslag.audit.map((a) => a.regel);

describe('documenten voor de consulent (golden case GC-067)', () => {
  it('GC-067: C-15 voegt DOC-1 toe aan M-1 op 2026-10-19: offerte, externe partij, traplift; niet zichtbaar', async () => {
    const { opslag, toevoegen } = opzet();

    const toegevoegd = await toevoegen.toevoegen(C15, 'M-1', {
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'traplift',
      inhoud: pdf,
    });

    expect(toegevoegd).toEqual({
      id: 'DOC-1',
      melding: 'M-1',
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'traplift',
      mediatype: 'application/pdf',
      grootte: pdf.byteLength,
      toegevoegdOp: '2026-10-19T10:00:00.000Z',
      zichtbaarVoorDeInwoner: 'nee',
    });
    expect(opslag.documenten.map((d) => [d.id, d.melding, d.soort, d.herkomst, d.onderwerp, d.vrijgegeven])).toEqual([
      ['DOC-1', 'M-1', 'offerte', 'externe partij', 'traplift', null],
    ]);
    expect(regels(opslag)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'toevoegen',
        objecttype: 'document',
        objectId: 'DOC-1',
        doel: 'onderzoek',
      },
    ]);
  });
});

describe('hetzelfde document nog een keer (GC-208; RG13, ADR-0046)', () => {
  const invoer = {
    soort: 'offerte',
    herkomst: 'externe partij',
    onderwerp: 'traplift',
    inhoud: pdf,
    inzending: '3f2c1a90-7c55-4c1e-9a53-0d8f1f6f2b11',
  };

  it('GC-208: hetzelfde document terug, niets opnieuw in de objectopslag, en een eigen auditregel; iets anders geweigerd', async () => {
    const { opslag, toevoegen, vrijgeven } = opzet();
    const eerste = await toevoegen.toevoegen(C15, 'M-1', invoer);
    await vrijgeven.vrijgeven(C15, 'M-1', eerste.id);
    opslag.audit = [];

    // Het antwoord is het document zoals het nu is: intussen vrijgegeven.
    expect(await toevoegen.toevoegen(C15, 'M-1', invoer)).toEqual({ ...eerste, zichtbaarVoorDeInwoner: 'ja' });

    expect(opslag.documenten).toHaveLength(1);
    expect(opslag.objecten.size).toBe(1);
    expect(regels(opslag)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'toevoegen herhaald',
        objecttype: 'document',
        objectId: 'DOC-1',
        doel: 'onderzoek',
      },
    ]);

    opslag.audit = [];
    const geweigerd = await fout(toevoegen.toevoegen(C15, 'M-1', { ...invoer, onderwerp: 'drempelhulp' }));
    expect(geweigerd).toMatchObject({ reden: 'al ontvangen' });
    expect(regels(opslag).map((r) => [r.handeling, r.objectId])).toEqual([['toevoegen geweigerd', 'DOC-1']]);
    expect(opslag.objecten.size).toBe(1);

    opslag.meldingen = opslag.meldingen.map((m) => ({ ...m, toegewezenAan: 'C-99' }));
    const vanEenAnder = await fout(toevoegen.toevoegen(C15, 'M-1', invoer));
    expect(`${statusVoorWeigering(vanEenAnder)}`).toBe('404');
  });

  it('de eerste poging loopt nog bij de objectopslag: de tweede vindt onder de lock het document van de eerste', async () => {
    const { opslag, toevoegen } = opzet();
    const [een, twee] = await Promise.all([
      toevoegen.toevoegen(C15, 'M-1', invoer),
      toevoegen.toevoegen(C15, 'M-1', invoer),
    ]);
    expect(twee).toEqual(een);
    expect(opslag.documenten).toHaveLength(1);
    expect(
      regels(opslag)
        .map((r) => r.handeling)
        .sort(),
    ).toEqual(['toevoegen', 'toevoegen herhaald']);
  });

  it.each([
    ['een ander bestand', { inhoud: new TextEncoder().encode('%PDF-1.7 een ander bestand') }],
    ['een andere soort', { soort: 'overig' }],
    ['een andere herkomst', { herkomst: 'inwoner' }],
    ['een andere omschrijving', { onderwerp: 'Geheim' }],
  ])('%s: 409, niets opgeslagen, met een auditregel op het bestaande document', async (_naam, anders) => {
    const { opslag, toevoegen } = opzet();
    await toevoegen.toevoegen(C15, 'M-1', invoer);
    opslag.audit = [];

    expect(statusVoorWeigering(await fout(toevoegen.toevoegen(C15, 'M-1', { ...invoer, ...anders })))).toBe(409);

    expect(opslag.documenten).toHaveLength(1);
    expect(opslag.objecten.size).toBe(1);
    expect(regels(opslag).map((r) => [r.handeling, r.objecttype, r.objectId])).toEqual([
      ['toevoegen geweigerd', 'document', 'DOC-1'],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('Geheim');
  });

  it('de sleutel van een document bij een andere melding: dezelfde 409, en de audit noemt dat document niet', async () => {
    const { opslag, toevoegen } = opzet();
    await toevoegen.toevoegen(C15, 'M-1', invoer);
    const eigen = await fout(toevoegen.toevoegen(C15, 'M-1', { ...invoer, onderwerp: 'x' }));
    opslag.audit = [];

    expect(await fout(toevoegen.toevoegen(C15, 'M-2', invoer))).toEqual(eigen);
    expect(regels(opslag).map((r) => [r.handeling, r.objecttype, r.objectId])).toEqual([
      ['toevoegen geweigerd', 'melding', 'M-2'],
    ]);
  });
});

describe('documenten: randgevallen (R-018)', () => {
  it('zonder toewijzing: 404 met toevoegen geweigerd; niets in de opslag of de database', async () => {
    const { opslag, toevoegen } = opzet();

    const weigering = await fout(
      toevoegen.toevoegen(C99, 'M-1', { soort: 'offerte', herkomst: 'inwoner', onderwerp: 'x', inhoud: pdf }),
    );

    expect(statusVoorWeigering(weigering)).toBe(404);
    expect(opslag.documenten).toEqual([]);
    expect(opslag.objecten.size).toBe(0);
    expect(regels(opslag).map((r) => [r.actor, r.handeling, r.objecttype, r.objectId])).toEqual([
      ['C-99', 'toevoegen geweigerd', 'melding', 'M-1'],
    ]);
  });

  it('een onbekende soort of een bestand dat geen PDF, JPEG of PNG is: 422, niets opgeslagen; het onderwerp staat niet in de fout', async () => {
    const { opslag, toevoegen } = opzet();

    const soort = await fout(
      toevoegen.toevoegen(C15, 'M-1', { soort: 'brief', herkomst: 'inwoner', onderwerp: 'Geheim', inhoud: pdf }),
    );
    const html = await fout(
      toevoegen.toevoegen(C15, 'M-1', {
        soort: 'overig',
        herkomst: 'inwoner',
        onderwerp: 'Geheim',
        inhoud: new TextEncoder().encode('<html><script>alert(1)</script>'),
      }),
    );

    expect([soort, html].map(statusVoorWeigering)).toEqual([422, 422]);
    expect(String(html)).toContain('alleen PDF, JPEG of PNG');
    // ADR-0028, aanvulling 2026-12-04: de fout ook als vaste waarde, voor het veld `reden` van de 422.
    expect([soort, html].map((w) => (w instanceof InvoerMetReden ? w.reden : undefined))).toEqual([
      'onbekende soort',
      'alleen PDF, JPEG of PNG',
    ]);
    expect(String(soort) + String(html) + JSON.stringify(opslag.audit)).not.toContain('Geheim');
    expect(opslag.objecten.size).toBe(0);
  });

  it('de lijst: per document een auditregel raadplegen; zonder toewijzing 404', async () => {
    const { opslag, toevoegen, bekijken } = opzet();
    await toevoegen.toevoegen(C15, 'M-1', {
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'a',
      inhoud: pdf,
    });
    await toevoegen.toevoegen(C15, 'M-1', {
      soort: 'medisch advies',
      herkomst: 'externe partij',
      onderwerp: 'b',
      inhoud: pdf,
    });
    opslag.audit = [];

    const { zaaknummer, documenten: lijst } = await bekijken.lijst(C15, 'M-1');

    expect(zaaknummer).toBe('2027-000001');

    expect(lijst.map((d) => [d.id, d.soort, d.zichtbaarVoorDeInwoner])).toEqual([
      ['DOC-1', 'offerte', 'nee'],
      ['DOC-2', 'medisch advies', 'nee'],
    ]);
    expect(regels(opslag).map((r) => [r.handeling, r.objecttype, r.objectId])).toEqual([
      ['raadplegen', 'document', 'DOC-1'],
      ['raadplegen', 'document', 'DOC-2'],
    ]);
    expect(statusVoorWeigering(await fout(bekijken.lijst(C99, 'M-1')))).toBe(404);
  });

  it('ophalen: de inhoud en dan pas de auditregel; een document bij een andere melding bestaat hier niet', async () => {
    const { opslag, toevoegen, bekijken } = opzet();
    await toevoegen.toevoegen(C15, 'M-1', {
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'a',
      inhoud: pdf,
    });
    opslag.audit = [];

    const gehaald = await bekijken.ophalen(C15, 'M-1', 'DOC-1');
    expect(gehaald).toEqual({ id: 'DOC-1', mediatype: 'application/pdf', inhoud: pdf });
    expect(statusVoorWeigering(await fout(bekijken.ophalen(C15, 'M-2', 'DOC-1')))).toBe(404);

    // De inhoud is weg: geen auditregel raadplegen, want er is niets geleverd.
    opslag.objecten.clear();
    await fout(bekijken.ophalen(C15, 'M-1', 'DOC-1'));
    expect(regels(opslag).map((r) => [r.handeling, r.objecttype, r.objectId])).toEqual([
      ['raadplegen', 'document', 'DOC-1'],
      ['raadplegen geweigerd', 'melding', 'M-2'],
    ]);
  });

  it('vrijgeven: één keer, met een auditregel; daarna 409', async () => {
    const { opslag, toevoegen, vrijgeven } = opzet();
    await toevoegen.toevoegen(C15, 'M-1', {
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'a',
      inhoud: pdf,
    });
    opslag.audit = [];

    expect((await vrijgeven.vrijgeven(C15, 'M-1', 'DOC-1')).zichtbaarVoorDeInwoner).toBe('ja');
    const nogEens = await fout(vrijgeven.vrijgeven(C15, 'M-1', 'DOC-1'));

    expect(nogEens).toBeInstanceOf(AlVrijgegeven);
    expect(statusVoorWeigering(nogEens)).toBe(409);
    expect(statusVoorWeigering(await fout(vrijgeven.vrijgeven(C99, 'M-1', 'DOC-1')))).toBe(404);
    expect(regels(opslag).map((r) => [r.actor, r.handeling, r.objecttype])).toEqual([
      ['C-15', 'vrijgeven', 'document'],
      ['C-15', 'vrijgeven geweigerd', 'document'],
      ['C-99', 'vrijgeven geweigerd', 'melding'],
    ]);
  });
});

// Gelijktijdig (ADR-0033, T3 en T5 in docs/dreigingsmodel/verslag.md). De geheugenopslag weigert schrijven
// zonder lock op de melding. Een andere transactie (zoals herverdelen) houdt de lock met `neemLock`.
describe('documenten: gelijktijdig (ADR-0033)', () => {
  const offerte = { soort: 'offerte', herkomst: 'externe partij', onderwerp: 'a', inhoud: pdf };

  it('twee vrijgaven tegelijk: één lukt, de ander krijgt 409 met een auditregel; één vrijgave', async () => {
    const { opslag, toevoegen, vrijgeven } = opzet();
    await toevoegen.toevoegen(C15, 'M-1', offerte);
    opslag.audit = [];

    const uitkomsten = await Promise.allSettled([
      vrijgeven.vrijgeven(C15, 'M-1', 'DOC-1'),
      vrijgeven.vrijgeven(C15, 'M-1', 'DOC-1'),
    ]);

    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    const geweigerd = uitkomsten.find((u) => u.status === 'rejected');
    expect(geweigerd?.status === 'rejected' && geweigerd.reason).toBeInstanceOf(AlVrijgegeven);
    expect(regels(opslag).map((r) => [r.handeling, r.objecttype, r.objectId])).toEqual([
      ['vrijgeven', 'document', 'DOC-1'],
      ['vrijgeven geweigerd', 'document', 'DOC-1'],
    ]);
  });

  it('T5: herverdelen houdt de lock; daarna geeft vrijgeven door de vorige consulent 404 met een auditregel', async () => {
    const { opslag, toevoegen, vrijgeven } = opzet();
    await toevoegen.toevoegen(C15, 'M-1', offerte);
    opslag.audit = [];

    const vrij = await opslag.neemLock('M-1');
    const bezig = fout(vrijgeven.vrijgeven(C15, 'M-1', 'DOC-1'));
    // Herverdelen wijzigt de toewijzing onder de lock en geeft hem dan vrij.
    await Promise.resolve();
    opslag.meldingen = opslag.meldingen.map((m) => (m.id === 'M-1' ? { ...m, toegewezenAan: 'C-99' } : m));
    vrij();

    expect(statusVoorWeigering(await bezig)).toBe(404);
    expect(opslag.documenten.map((d) => d.vrijgegeven)).toEqual([null]);
    expect(regels(opslag).map((r) => [r.actor, r.handeling, r.objecttype, r.objectId])).toEqual([
      ['C-15', 'vrijgeven geweigerd', 'melding', 'M-1'],
    ]);
  });

  it('toevoegen: de upload gaat buiten de lock; is de toegang daarna weg, dan 404 met een auditregel', async () => {
    const { opslag, toevoegen } = opzet();
    const bewaar = opslag.bewaar.bind(opslag);
    let lockTijdensUpload: boolean | undefined;
    // Tijdens de upload herverdeelt de teamleider M-1 naar C-99.
    opslag.bewaar = async (gemeente, inhoud) => {
      lockTijdensUpload = opslag.isVergrendeld('M-1');
      opslag.meldingen = opslag.meldingen.map((m) => (m.id === 'M-1' ? { ...m, toegewezenAan: 'C-99' } : m));
      return bewaar(gemeente, inhoud);
    };

    const weigering = await fout(toevoegen.toevoegen(C15, 'M-1', offerte));

    expect(lockTijdensUpload).toBe(false);
    expect(statusVoorWeigering(weigering)).toBe(404);
    expect(opslag.documenten).toEqual([]);
    // Een los object in de bucket; dat accepteert ADR-0030.
    expect(opslag.objecten.size).toBe(1);
    expect(regels(opslag).map((r) => [r.actor, r.handeling, r.objecttype, r.objectId])).toEqual([
      ['C-15', 'toevoegen geweigerd', 'melding', 'M-1'],
    ]);
  });
});

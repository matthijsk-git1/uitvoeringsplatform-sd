import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Documentsoort, Herkomst } from '../domain/document.js';
import { AlVrijgegeven, DocumentenBekijken, DocumentToevoegen, DocumentVrijgeven } from './documenten-consulent.js';
import { DocumentenVoorDeInwoner } from './documenten-inwoner.js';
import type { OpgeslagenDocument } from './documentopslag.js';
import { EigenZaakInzien, type PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenDocumentopslag } from './geheugen-documentopslag.testhulp.js';
import { InvoerMetReden } from './melding-herverdelen.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { PersoonlijkPlanIndienen } from './persoonlijk-plan.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// Golden cases GC-112 t/m GC-119: documenten bij een melding voor de consulent en in het portaal (R-018), en het
// persoonlijk plan bij de documenten (R-020). Gemeente Vlietdorp; ID's synthetisch [A]. Peildatum 2026-11-16
// (maandag). M-1 is van P-1 (Kees), status in behandeling, toegewezen aan C-15. P-2 (Marieke) heeft geen rol bij
// M-1. C-20 is consulent in hetzelfde team, maar M-1 is niet aan C-20 toegewezen.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
const P1 = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const P2 = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };
const pdf = new TextEncoder().encode('%PDF-1.7 synthetische offerte voor een traplift');
const nu = '2026-11-16T09:00:00.000Z';

function opzet(ids: string[] = ['DOC-1']) {
  const opslag = new GeheugenDocumentopslag();
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-11-02',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
  ];
  opslag.betrokkenheden = [{ melding: 'M-1', persoon: 'P-1', rol: 'cliënt' }];
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async (_g, melding, persoon) =>
      opslag.betrokkenheden.filter((b) => b.melding === melding && b.persoon === persoon).map((b) => b.rol),
    zaak: async (_g, id) =>
      id === 'M-1'
        ? {
            id,
            zaaknummer: zaaknummerBij(id),
            meldingsdatum: '2026-11-02',
            status: 'in behandeling',
            hulpvraag: null,
            eersteVerstrekking: null,
            persoonlijkePlannen: opslag.documenten
              .filter((d) => d.soort === 'persoonlijk plan' && d.herkomst === 'inwoner')
              .map((d) => d.toegevoegdOp),
          }
        : undefined,
    meldingenAlsCliënt: async () => [],
  };
  const volgende = [...ids];
  const nieuwId = () => volgende.shift() ?? 'DOC-X';
  return {
    opslag,
    portaal,
    toevoegen: new DocumentToevoegen(opslag, opslag, () => nu, nieuwId),
    bekijken: new DocumentenBekijken(opslag, opslag, () => kalenderdatum('2027-01-20')),
    vrijgeven: new DocumentVrijgeven(opslag, () => nu),
    inwoner: new DocumentenVoorDeInwoner(portaal, opslag, opslag),
    plan: new PersoonlijkPlanIndienen(portaal, opslag, opslag, () => nu, nieuwId),
  };
}

/** Een document dat er al is, met de inhoud in de objectopslag. */
async function bestaand(
  opslag: GeheugenDocumentopslag,
  id: string,
  soort: Documentsoort,
  herkomst: Herkomst,
  vrijgegeven: OpgeslagenDocument['vrijgegeven'],
): Promise<OpgeslagenDocument> {
  const bewaard = await opslag.bewaar(vlietdorp, pdf);
  return {
    id,
    melding: 'M-1',
    soort,
    herkomst,
    onderwerp: `onderwerp van ${id}`,
    mediatype: 'application/pdf',
    grootte: bewaard.grootte,
    sha256: bewaard.sha256,
    objectsleutel: bewaard.sleutel,
    objectversie: bewaard.versie,
    toegevoegdDoor: 'C-15',
    toegevoegdOp: '2026-11-09T10:00:00.000Z',
    vrijgegeven,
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

describe('documenten bij een melding (golden cases GC-112 t/m GC-119)', () => {
  // Was V-38 (R-018).
  it('GC-112: een document dat niet is vrijgegeven, staat niet in de lijst van het portaal', async () => {
    const { opslag, inwoner } = opzet();
    opslag.documenten = [
      await bestaand(opslag, 'DOC-1', 'offerte', 'externe partij', null),
      await bestaand(opslag, 'DOC-3', 'overig', 'consulent', { door: 'C-15', tijdstip: '2026-11-10T10:00:00.000Z' }),
    ];

    const lijst = await inwoner.lijst(P1, 'M-1');

    expect(lijst.map((d) => d.id)).toEqual(['DOC-3']);
    expect(lijst[0]).not.toHaveProperty('herkomst');
    expect(lijst[0]).not.toHaveProperty('toegevoegdDoor');
    expect(regels(opslag)).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'raadplegen',
        objecttype: 'document',
        objectId: 'DOC-3',
        doel: 'eigen zaak volgen',
      },
    ]);
    expect(regels(opslag).filter((r) => r.objectId === 'DOC-1')).toEqual([]);
  });

  // Was V-39 (R-018).
  it('GC-113: na het vrijgeven haalt de inwoner het document op, byte voor byte, als bijlage', async () => {
    const { opslag, toevoegen, vrijgeven, inwoner } = opzet();
    await toevoegen.toevoegen(C15, 'M-1', {
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'traplift',
      inhoud: pdf,
    });
    expect(opslag.documenten.map((d) => [d.id, d.vrijgegeven])).toEqual([['DOC-1', null]]);
    opslag.audit = [];

    const vrij = await vrijgeven.vrijgeven(C15, 'M-1', 'DOC-1');
    const gehaald = await inwoner.ophalen(P1, 'M-1', 'DOC-1');

    expect(vrij.zichtbaarVoorDeInwoner).toBe('ja');
    expect(opslag.documenten.map((d) => [d.id, d.vrijgegeven])).toEqual([['DOC-1', { door: 'C-15', tijdstip: nu }]]);
    expect(gehaald).toEqual({ id: 'DOC-1', mediatype: 'application/pdf', inhoud: pdf });
    expect(regels(opslag)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'vrijgeven',
        objecttype: 'document',
        objectId: 'DOC-1',
        doel: 'onderzoek',
      },
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'raadplegen',
        objecttype: 'document',
        objectId: 'DOC-1',
        doel: 'eigen zaak volgen',
      },
    ]);
  });

  // Was V-40 (R-018).
  it('GC-114: alleen de cliënt ziet een vrijgegeven document: P-2 krijgt 404', async () => {
    const { opslag, inwoner } = opzet();
    opslag.documenten = [
      await bestaand(opslag, 'DOC-1', 'offerte', 'externe partij', {
        door: 'C-15',
        tijdstip: '2026-11-10T10:00:00.000Z',
      }),
    ];

    const weigering = await fout(inwoner.ophalen(P2, 'M-1', 'DOC-1'));

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    for (const iets of ['DOC-1', 'onderwerp van', 'P-1']) expect(String(weigering)).not.toContain(iets);
    expect(regels(opslag)).toEqual([
      {
        actor: 'P-2',
        actortype: 'persoon',
        handeling: 'raadplegen geweigerd',
        objecttype: 'document',
        objectId: 'DOC-1',
        doel: 'eigen zaak volgen',
      },
    ]);
  });

  // Was V-41 (R-018).
  it('GC-115: een document wordt maar één keer vrijgegeven: nog eens is 409, de vrijgave van 2026-11-10 blijft', async () => {
    const { opslag, vrijgeven } = opzet();
    const eerder = { door: 'C-15', tijdstip: '2026-11-10T10:00:00.000Z' };
    opslag.documenten = [await bestaand(opslag, 'DOC-1', 'offerte', 'externe partij', eerder)];

    const weigering = await fout(vrijgeven.vrijgeven(C15, 'M-1', 'DOC-1'));

    expect(weigering).toBeInstanceOf(AlVrijgegeven);
    expect(String(statusVoorWeigering(weigering))).toBe('409');
    expect(opslag.documenten.map((d) => [d.id, d.vrijgegeven])).toEqual([['DOC-1', eerder]]);
    expect(regels(opslag)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'vrijgeven geweigerd',
        objecttype: 'document',
        objectId: 'DOC-1',
        doel: 'onderzoek',
      },
    ]);
  });

  // Was V-42 (R-018).
  it('GC-116: een bestand dat geen PDF, JPEG of PNG is, wordt geweigerd: 422, niets opgeslagen', async () => {
    const { opslag, toevoegen } = opzet();

    const weigering = await fout(
      toevoegen.toevoegen(C15, 'M-1', {
        soort: 'offerte',
        herkomst: 'externe partij',
        onderwerp: 'Synthetisch onderwerp',
        inhoud: new TextEncoder().encode('Synthetische platte tekst, geen PDF'),
      }),
    );

    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect(weigering).toBeInstanceOf(InvoerMetReden);
    expect((weigering as InvoerMetReden).reden).toBe('alleen PDF, JPEG of PNG');
    expect(String(weigering)).not.toContain('Synthetisch');
    expect(opslag.documenten).toEqual([]);
    expect(opslag.objecten.size).toBe(0);
    expect(regels(opslag)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'toevoegen geweigerd',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'onderzoek',
      },
    ]);
  });

  // Was V-43 (R-018).
  it('GC-117: een andere consulent ziet de documenten bij een melding van een collega niet: 404', async () => {
    const { opslag, bekijken } = opzet();
    opslag.documenten = [await bestaand(opslag, 'DOC-1', 'offerte', 'externe partij', null)];

    const weigering = await fout(bekijken.lijst(C20, 'M-1'));

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    for (const iets of ['M-1', 'DOC-1', 'P-1']) expect(String(weigering)).not.toContain(iets);
    expect(regels(opslag)).toEqual([
      {
        actor: 'C-20',
        actortype: 'medewerker',
        handeling: 'raadplegen geweigerd',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'onderzoek',
      },
    ]);
    expect(regels(opslag).filter((r) => r.objectId === 'DOC-1')).toEqual([]);
  });

  // Was V-44 (R-018).
  it('GC-118: elk document dat de consulent in de lijst ziet, staat in de audittrail', async () => {
    const { opslag, bekijken } = opzet();
    opslag.documenten = [
      await bestaand(opslag, 'DOC-1', 'offerte', 'externe partij', null),
      await bestaand(opslag, 'DOC-2', 'medisch advies', 'externe partij', null),
    ];

    const { documenten: lijst } = await bekijken.lijst(C15, 'M-1');

    expect(lijst.map((d) => [d.id, d.soort, d.herkomst, d.onderwerp, d.zichtbaarVoorDeInwoner])).toEqual([
      ['DOC-1', 'offerte', 'externe partij', 'onderwerp van DOC-1', 'nee'],
      ['DOC-2', 'medisch advies', 'externe partij', 'onderwerp van DOC-2', 'nee'],
    ]);
    const regel = (objectId: string): AuditRegel => ({
      actor: 'C-15',
      actortype: 'medewerker',
      handeling: 'raadplegen',
      objecttype: 'document',
      objectId,
      doel: 'onderzoek',
    });
    expect(regels(opslag)).toEqual([regel('DOC-1'), regel('DOC-2')]);
  });

  // Was V-45 (R-020, R-018).
  it('GC-119: het persoonlijk plan van de inwoner staat bij de documenten van de consulent', async () => {
    const { opslag, portaal, plan, bekijken } = opzet(['DOC-4']);

    const ontvangen = await plan.indienen(P1, 'M-1', new TextEncoder().encode('%PDF-1.7 synthetisch persoonlijk plan'));
    const { documenten: lijst } = await bekijken.lijst(C15, 'M-1');
    const zaakaudit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
    const mijnZaak = await new EigenZaakInzien(
      portaal,
      { schrijf: async (gemeente, regel) => void zaakaudit.push({ gemeente, regel }) },
      () => kalenderdatum('2026-11-16'),
    ).inzien(P1, 'M-1');

    expect(ontvangen).toEqual({ melding: 'M-1', document: 'DOC-4', ontvangenOp: '2026-11-16T09:00:00.000Z' });
    expect(lijst.map((d) => [d.id, d.soort, d.herkomst, d.zichtbaarVoorDeInwoner])).toEqual([
      ['DOC-4', 'persoonlijk plan', 'inwoner', 'nee'],
    ]);
    expect(mijnZaak.persoonlijkPlan.ontvangen).toEqual(['2026-11-16T09:00:00.000Z']);
    expect(regels(opslag).filter((r) => r.objectId === 'DOC-4')).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'toevoegen',
        objecttype: 'document',
        objectId: 'DOC-4',
        doel: 'persoonlijk plan indienen',
      },
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'document',
        objectId: 'DOC-4',
        doel: 'onderzoek',
      },
    ]);
  });
});

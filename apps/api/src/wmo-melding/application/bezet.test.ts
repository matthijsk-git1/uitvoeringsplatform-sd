import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { alsTekst, Log } from '../../log/log.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { verdeelNaOntvangst } from '../verdelen-na-ontvangst.js';
import { CorrectieNietOvernemen, CorrectieVerwerken } from './correctie-afhandelen.js';
import { CorrectieVragen } from './correctie-vragen.js';
import { DocumentToevoegen, DocumentVrijgeven } from './documenten-consulent.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenDocumentopslag } from './geheugen-documentopslag.testhulp.js';
import { GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import { CONCEPT_BIJGEWERKT, GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { MeldingHerverdelen } from './melding-herverdelen.js';
import { MeldingOppakken } from './melding-oppakken.js';
import { MeldingVerdelen } from './melding-verdelen.js';
import { PersoonlijkPlanIndienen } from './persoonlijk-plan.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import { ContactmomentRegistreren, ContactmomentVastleggen } from './contactmoment.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import { MeldingIndienen } from './melding-indienen.js';
import { PersoonKoppelen } from './persoon-koppelen.js';
import type { MeldingGegevens } from './poorten.js';
import { ConceptBijwerken } from './verslag-opstellen.js';
import { VerslagReageren } from './verslag-reageren.js';
import { VerslagVerstrekken } from './verslag-verstrekken.js';
import { WerkOverdragen } from './werk-overdragen.js';
import { KEES_GEGEVENS, TESTBSN_A } from '../../testhulp/bsn.testhulp.js';

// ADR-0033, aanvulling 2026-11-14: een lock_timeout. Houdt een andere transactie de lock op de melding of het
// team te lang vast, dan geeft de opslag `MeldingBezet`. De use case schrijft dan in een nieuwe transactie één
// auditregel `<handeling> bezet` (actor, object, doel) en geeft de fout door; er is verder niets geschreven.
// Gemeente Vlietdorp; ID's synthetisch [A]. M-1 is van P-1 en toegewezen aan C-15, in team T-V1.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const TL1 = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const NU = '2026-11-14T10:00:00.000Z';
const pdf = new TextEncoder().encode('%PDF-1.7 synthetisch document');

const M1: MeldingGegevens = {
  id: 'M-1',
  zaaknummer: '2027-000001',
  meldingsdatum: '2026-11-02',
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  team: 'T-V1',
};

const onderwerpen = (a: string): Onderwerp[] =>
  LETTERS.map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    nietVanToepassingReden: null,
    herkomst: 'gesprek 2026-11-02',
  }));
const invoer = (a: string) =>
  onderwerpen(a).map((o) => ({ letter: o.letter, inhoud: o.inhoud ?? undefined, herkomst: o.herkomst ?? undefined }));

const portaal: PortaalLezer = {
  persoonMetBsn: async () => 'P-1',
  rollenBij: async (_g, melding, persoon) => (melding === 'M-1' && persoon === 'P-1' ? ['cliënt'] : []),
  zaak: async () => undefined,
  meldingenAlsCliënt: async () => [],
};

/** Een verslag met versie 1 en een open correctieverzoek; de lock op M-1 is bezet. */
function verslagBezet(): GeheugenVerslagopslag {
  const opslag = new GeheugenVerslagopslag();
  opslag.meldingen = [M1];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.instemmingen.add('P-1');
  opslag.zetConcept('M-1', 'V-1', onderwerpen('Synthetisch: oud.'));
  opslag.versies.set('V-1', [
    { versie: 1, verstrektOp: '2026-11-10T09:00:00.000Z', verstrektAan: 'P-1', onderwerpen: onderwerpen('oud') },
  ]);
  opslag.correctieverzoeken.push({
    id: 'CV-1',
    verslag: 'V-1',
    versie: 1,
    persoon: 'P-1',
    tekst: 'Synthetisch: correctie',
    ingediendOp: '2026-11-11T09:00:00.000Z',
    afhandeling: null,
  });
  opslag.bezet.add('M-1');
  return opslag;
}

function documentenBezet(): GeheugenDocumentopslag {
  const opslag = new GeheugenDocumentopslag();
  opslag.meldingen = [M1];
  opslag.betrokkenheden = [{ melding: 'M-1', persoon: 'P-1', rol: 'cliënt' }];
  opslag.documenten = [
    {
      id: 'DOC-1',
      melding: 'M-1',
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'Synthetisch: offerte',
      mediatype: 'application/pdf',
      grootte: pdf.byteLength,
      sha256: 'x',
      objectsleutel: 'obj-0',
      objectversie: 'v1',
      toegevoegdDoor: 'C-15',
      toegevoegdOp: '2026-11-10T09:00:00.000Z',
      vrijgegeven: null,
    },
  ];
  opslag.bezet.add('M-1');
  return opslag;
}

function verdelenBezet(): GeheugenVerdeelopslag {
  const opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = [{ ...M1, wijkcode: null }];
  opslag.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
  ];
  opslag.bezet.add('T-V1');
  return opslag;
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een fout');
}

const regels = (audit: { regel: AuditRegel }[]) => audit.map((a) => a.regel);

describe('lock bezet: MeldingBezet met één auditregel `... bezet` (ADR-0033, aanvulling 2026-11-14)', () => {
  const consulent = (handeling: string, doel = 'onderzoek'): AuditRegel => ({
    actor: 'C-15',
    actortype: 'medewerker',
    handeling,
    objecttype: 'melding',
    objectId: 'M-1',
    doel: doel as AuditRegel['doel'],
  });
  const inwoner = (handeling: string, doel: string): AuditRegel => ({
    actor: 'P-1',
    actortype: 'persoon',
    handeling,
    objecttype: 'melding',
    objectId: 'M-1',
    doel: doel as AuditRegel['doel'],
  });

  describe('het verslag', () => {
    const gevallen: [string, (o: GeheugenVerslagopslag) => Promise<unknown>, AuditRegel][] = [
      [
        'verslag bijwerken',
        (o) =>
          new ConceptBijwerken(
            o,
            () => NU,
            () => 'V-2',
          ).bijwerken(C15, 'M-1', invoer('nieuw'), null),
        consulent('verslag bijwerken bezet'),
      ],
      [
        'verstrekken',
        (o) => new VerslagVerstrekken(o, () => NU).verstrekken(C15, 'M-1', CONCEPT_BIJGEWERKT),
        consulent('verstrekken bezet'),
      ],
      [
        'een correctie verwerken',
        (o) => new CorrectieVerwerken(o, () => NU).verwerken(C15, 'M-1', 'CV-1', invoer('nieuw'), CONCEPT_BIJGEWERKT),
        consulent('corrigeren bezet'),
      ],
      [
        'een correctie niet overnemen',
        (o) => new CorrectieNietOvernemen(o, () => NU).nietOvernemen(C15, 'M-1', 'CV-1', { uitleg: 'Synthetisch.' }),
        consulent('correctie afhandelen bezet'),
      ],
      [
        'reageren (inwoner)',
        (o) => new VerslagReageren(portaal, o, () => NU).reageren(KEES, 'M-1', { verslag: 'eens' }),
        inwoner('reageren bezet', 'reageren op eigen zaak'),
      ],
      [
        'een correctie vragen (inwoner)',
        (o) =>
          new CorrectieVragen(
            portaal,
            o,
            () => NU,
            () => 'CV-2',
          ).vragen(KEES, 'M-1', { tekst: 'Synthetisch: klopt niet.' }),
        inwoner('correctie vragen bezet', 'eigen zaak volgen'),
      ],
    ];

    it.each(gevallen)('%s: MeldingBezet, één auditregel, niets geschreven', async (_naam, doe, verwacht) => {
      const opslag = verslagBezet();
      const vooraf = {
        concept: opslag.concepten.get('V-1'),
        versies: opslag.versies.get('V-1'),
        reacties: [...opslag.reacties],
        correctieverzoeken: [...opslag.correctieverzoeken],
        taken: [...opslag.taken],
      };

      expect(await fout(doe(opslag))).toBeInstanceOf(MeldingBezet);

      expect(regels(opslag.audit)).toEqual([verwacht]);
      expect(opslag.audit[0]?.gemeente).toBe(vlietdorp);
      expect({
        concept: opslag.concepten.get('V-1'),
        versies: opslag.versies.get('V-1'),
        reacties: opslag.reacties,
        correctieverzoeken: opslag.correctieverzoeken,
        taken: opslag.taken,
      }).toEqual(vooraf);
    });
  });

  describe('documenten', () => {
    it('een document toevoegen: MeldingBezet, één auditregel `toevoegen bezet`, geen document', async () => {
      const opslag = documentenBezet();
      let nr = 0;
      const toevoegen = new DocumentToevoegen(
        opslag,
        opslag,
        () => NU,
        () => `DOC-N${++nr}`,
      );

      const f = await fout(
        toevoegen.toevoegen(C15, 'M-1', { soort: 'offerte', herkomst: 'externe partij', onderwerp: 'x', inhoud: pdf }),
      );

      expect(f).toBeInstanceOf(MeldingBezet);
      expect(regels(opslag.audit)).toEqual([consulent('toevoegen bezet')]);
      expect(opslag.documenten.map((d) => d.id)).toEqual(['DOC-1']);
    });

    it('een document vrijgeven: MeldingBezet, één auditregel `vrijgeven bezet`, niet vrijgegeven', async () => {
      const opslag = documentenBezet();

      expect(await fout(new DocumentVrijgeven(opslag, () => NU).vrijgeven(C15, 'M-1', 'DOC-1'))).toBeInstanceOf(
        MeldingBezet,
      );
      expect(regels(opslag.audit)).toEqual([consulent('vrijgeven bezet')]);
      expect(opslag.documenten[0]?.vrijgegeven).toBeNull();
    });

    it('een persoonlijk plan: MeldingBezet, één auditregel `toevoegen bezet` van de inwoner, geen document', async () => {
      const opslag = documentenBezet();
      const indienen = new PersoonlijkPlanIndienen(
        portaal,
        opslag,
        opslag,
        () => NU,
        () => 'DOC-PP',
      );

      expect(await fout(indienen.indienen(KEES, 'M-1', pdf))).toBeInstanceOf(MeldingBezet);
      expect(regels(opslag.audit)).toEqual([inwoner('toevoegen bezet', 'persoonlijk plan indienen')]);
      expect(opslag.documenten.map((d) => d.id)).toEqual(['DOC-1']);
    });
  });

  describe('de lock op het team', () => {
    const teamleider = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: 'TL-1',
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: 'werk verdelen',
    });

    it('herverdelen: MeldingBezet, één auditregel `herverdelen bezet` op de melding, toewijzing ongewijzigd', async () => {
      const opslag = verdelenBezet();
      const herverdelen = new MeldingHerverdelen(opslag, () => NU);

      expect(
        await fout(herverdelen.herverdeel(TL1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' })),
      ).toBeInstanceOf(MeldingBezet);
      expect(regels(opslag.audit)).toEqual([teamleider('herverdelen bezet', 'melding', 'M-1')]);
      expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
      expect(opslag.toewijzingen).toEqual([]);
      expect(opslag.taken).toEqual([]);
    });

    it('overdragen: MeldingBezet, één auditregel `overdragen bezet` op het team, niets overgedragen', async () => {
      const opslag = verdelenBezet();
      const overdragen = new WerkOverdragen(opslag, () => NU);

      expect(
        await fout(overdragen.draagOver(TL1, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' })),
      ).toBeInstanceOf(MeldingBezet);
      expect(regels(opslag.audit)).toEqual([teamleider('overdragen bezet', 'team', 'T-V1')]);
      expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
      expect(opslag.toewijzingen).toEqual([]);
    });

    it('verdelen door de systeemactor: MeldingBezet, geen auditregel en niets toegewezen', async () => {
      const opslag = verdelenBezet();
      opslag.meldingen = [{ ...M1, toegewezenAan: null, status: 'nieuw', wijkcode: null }];

      expect(await fout(new MeldingVerdelen(opslag, () => NU).verdeel(vlietdorp, 'M-1'))).toBeInstanceOf(MeldingBezet);
      expect(opslag.audit).toEqual([]);
      expect(opslag.toewijzingen).toEqual([]);
      expect(opslag.meldingen[0]?.toegewezenAan).toBeNull();
    });

    it('verdelen na ontvangst: MeldingBezet komt alleen in de log, met de naam van de fout', async () => {
      const opslag = verdelenBezet();
      opslag.meldingen = [{ ...M1, toegewezenAan: null, status: 'nieuw', wijkcode: null }];
      const log: string[] = [];
      const logboek = new Log(
        { info: () => undefined, waarschuwing: () => undefined, fout: (r) => log.push(r) },
        alsTekst,
      );

      await verdeelNaOntvangst(new MeldingVerdelen(opslag, () => NU), logboek)(vlietdorp, 'M-1');

      expect(log).toEqual(['vlietdorp: verdelen van melding M-1 mislukt: MeldingBezet']);
    });
  });

  it('oppakken: de update wacht op de lock; MeldingBezet met één auditregel `oppakken bezet`', async () => {
    const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
    const nieuw = { ...M1, status: 'nieuw' as const };
    const oppakken = new MeldingOppakken(
      {
        signaalgrenzen: async () => [],
        toegewezenAan: async () => [nieuw],
        haal: async () => nieuw,
        bijTeams: async () => [nieuw],
      },
      {
        wijzigStatus: async () => {
          throw new MeldingBezet();
        },
      },
      { schrijf: async (gemeente, regel) => void audit.push({ gemeente, regel }) },
    );

    expect(await fout(oppakken.pakOp(C15, 'M-1'))).toBeInstanceOf(MeldingBezet);
    expect(regels(audit)).toEqual([consulent('oppakken bezet')]);
  });

  describe('koppelen en melden: de zaakopslag (besluit 2 van plan-vervolg-in-sporen.md)', () => {
    // Er is nog geen melding of contactmoment: de regel noemt het ID dat het niet werd, zoals `... geweigerd`.
    // Kees is P-1 en is bij Vlietdorp bekend; contactmoment K-0 is aan hem gekoppeld.
    function zaakBezet() {
      const opslag = new GeheugenZaakopslag();
      opslag.personen = [{ id: 'P-1', bsn: KEES.bsn, bsnHerkomst: 'H-0', ...KEES_GEGEVENS, gegevensHerkomst: 'H-0' }];
      opslag.contactmomenten = [
        {
          id: 'K-0',
          kanaal: 'telefoon',
          onderwerp: 'algemene voorziening',
          tijdstip: '2026-11-13T09:00:00.000Z',
          persoon: 'P-1',
          vastgelegdDoor: 'C-15',
        },
      ];
      opslag.bezet = true;
      const volgende = volgnummers('NIEUW-1', 'NIEUW-2', 'NIEUW-3');
      const koppelen = new PersoonKoppelen(new GesimuleerdeBrp({}), volgende);
      const verdeeld: string[] = [];
      return {
        opslag,
        verdeeld,
        vastleggen: new ContactmomentVastleggen(opslag, () => NU, volgende),
        registreren: new ContactmomentRegistreren(
          opslag,
          koppelen,
          volgende,
          () => NU,
          async (_g, m) => {
            verdeeld.push(m);
          },
        ),
        melden: new MeldingIndienen(
          opslag,
          koppelen,
          volgende,
          () => NU,
          async (_g, m) => {
            verdeeld.push(m);
          },
        ),
      };
    }
    const vooraf = (o: GeheugenZaakopslag) => ({
      meldingen: [...o.meldingen],
      contactmomenten: [...o.contactmomenten],
      registraties: [...o.contactmomentmeldingen],
      betrokkenheden: [...o.betrokkenheden],
      berichten: [...o.berichten],
    });

    it('registreren als melding: MeldingBezet, één auditregel `registreren als melding bezet` op het contactmoment', async () => {
      const { opslag, registreren, verdeeld } = zaakBezet();
      const eerst = vooraf(opslag);

      expect(await fout(registreren.registreer(C15, 'K-0'))).toBeInstanceOf(MeldingBezet);

      expect(regels(opslag.audit)).toEqual([
        {
          actor: 'C-15',
          actortype: 'medewerker',
          handeling: 'registreren als melding bezet',
          objecttype: 'contactmoment',
          objectId: 'K-0',
          doel: 'melding ontvangen',
        },
      ]);
      expect(opslag.audit[0]?.gemeente).toBe(vlietdorp);
      expect(vooraf(opslag)).toEqual(eerst);
      expect(verdeeld).toEqual([]);
    });

    it('een contactmoment met een BSN vastleggen: MeldingBezet, één auditregel `contactmoment vastleggen bezet`', async () => {
      const { opslag, vastleggen } = zaakBezet();
      const eerst = vooraf(opslag);

      expect(
        await fout(
          vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: KEES.bsn }),
        ),
      ).toBeInstanceOf(MeldingBezet);

      expect(regels(opslag.audit)).toEqual([
        {
          actor: 'C-15',
          actortype: 'medewerker',
          handeling: 'contactmoment vastleggen bezet',
          objecttype: 'contactmoment',
          objectId: 'NIEUW-1',
          doel: 'contact vastleggen',
        },
      ]);
      expect(vooraf(opslag)).toEqual(eerst);
      expect(opslag.auditAlsTekst()).not.toContain(KEES.bsn);
    });

    it('een anoniem contactmoment vastleggen: MeldingBezet zonder auditregel, zoals de weigering (GC-033)', async () => {
      const { opslag, vastleggen } = zaakBezet();
      const eerst = vooraf(opslag);

      expect(
        await fout(vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening' })),
      ).toBeInstanceOf(MeldingBezet);

      expect(opslag.audit).toEqual([]);
      expect(vooraf(opslag)).toEqual(eerst);
    });

    it('melden in het portaal: MeldingBezet, één auditregel `melding indienen bezet` met de inlog als actor', async () => {
      const { opslag, melden, verdeeld } = zaakBezet();
      const eerst = vooraf(opslag);

      expect(
        await fout(melden.indienen(KEES, { melding: { voor: 'zichzelf' }, hulpvraag: 'Synthetisch: hulp' })),
      ).toBeInstanceOf(MeldingBezet);

      expect(regels(opslag.audit)).toEqual([
        {
          actor: 'u-kees',
          actortype: 'inlog',
          handeling: 'melding indienen bezet',
          objecttype: 'melding',
          objectId: 'NIEUW-1',
          doel: 'melden',
        },
      ]);
      expect(vooraf(opslag)).toEqual(eerst);
      expect(verdeeld).toEqual([]);
      expect(opslag.auditAlsTekst()).not.toContain(KEES.bsn);
    });
  });
});

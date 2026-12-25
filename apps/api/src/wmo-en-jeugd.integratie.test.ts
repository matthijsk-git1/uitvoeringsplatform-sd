import { type Kysely, sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { persoonInGebruik } from './archief/adapters/database/persoon-in-gebruik.js';
import { Audittrail } from './audit/audittrail.js';
import type { Schema } from './database/schema.js';
import { leesConfiguratie } from './gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from './gemeente/gemeente.js';
import { GemeenteDatabases } from './gemeente/gemeente-databases.js';
import { InzendingAlOntvangen } from './inzending/inzending.js';
import { JeugdOpslag } from './jeugd/adapters/database/jeugd-opslag.js';
import { JeugdwerkOpslag } from './jeugd/adapters/database/jeugdwerk-opslag.js';
import { HmacKindsleutels } from './jeugd/adapters/kindsleutel.js';
import { EigenJeugdaanvragen } from './jeugd/application/eigen-jeugdaanvragen.js';
import { JeugdhulpAanvragen } from './jeugd/application/jeugdhulp-aanvragen.js';
import { JeugdwerkVerdelen } from './jeugd/application/jeugdwerk-verdelen.js';
import { JeugdaanvraagNietGevonden } from './jeugd/application/jeugdmedewerker.js';
import { JeugdzakenBehandelen } from './jeugd/application/jeugdzaken-behandelen.js';
import { metNieuwePogingBijBotsing } from './jeugd/application/jeugdopslag.js';
import { KinderenToetsen, NietBeschikbaar } from './jeugd/application/kinderen-toetsen.js';
import { KinderenTonen } from './jeugd/application/kinderen-tonen.js';
import { legEersteVoorkeurVast } from './kennisgeving/application/eerste-voorkeur.js';
import { nuAlsTijdstip, vandaagInNederland } from './klok.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from './personen/adapters/gesimuleerde-brp.js';
import { kiesGezagsbron } from './personen/adapters/gezagsbron-keuze.js';
import { TESTINWONERS, TESTKINDEREN } from './personen/adapters/testinwoners.js';
import type { Gezagsbron } from './personen/application/gezagsbron.js';
import type { Inwoner } from './personen/application/inwoner.js';
import { koppelOpBsn, type Koppelopslag } from './personen/application/koppel-op-bsn.js';
import { type Bsn, parseBsn } from './personen/domain/koppelen.js';
import { vrijeTestnummers } from './testhulp/bsn.testhulp.js';
import { beheerdatabase, laatGezagsbronZeggen, TESTTEAM_JEUGD, zetJeugdteam } from './testhulp/jeugd.testhulp.js';
import { BerichtOpslag } from './wmo-melding/adapters/database/bericht-opslag.js';
import { MeldingOpslag } from './wmo-melding/adapters/database/melding-opslag.js';
import { PortaalOpslag } from './wmo-melding/adapters/database/portaal-opslag.js';
import { TeamOpslag } from './wmo-melding/adapters/database/team-opslag.js';
import { ZaakOpslag } from './wmo-melding/adapters/database/zaak-opslag.js';
import { Berichten } from './wmo-melding/application/berichten.js';
import { MeldingInzien, MeldingNietGevonden } from './wmo-melding/application/melding-inzien.js';
import { TeamwerkvoorraadBekijken } from './wmo-melding/application/teamwerkvoorraad-bekijken.js';
import { PersoonKoppelen } from './wmo-melding/application/persoon-koppelen.js';
import { metNieuwePoging } from './wmo-melding/application/zaakopslag.js';
import { MeldingIndienen } from './wmo-melding/application/melding-indienen.js';

// Wmo en Jeugd naast elkaar in dezelfde gemeentedatabase (ADR-0042; R-037 tot en met R-039 van jeugd): dezelfde ouder
// meldt bij de Wmo en vraagt aan bij Jeugd, met de echte tabellen, rechten en nagebootste bronnen, zonder Keycloak. De
// testinwoners zijn gedeeld (LES-0011): een test rekent niet op een lege database, alleen op wat ze zelf maakte.
const configuratie = leesConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const VLIETDORP: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const HEUVELSTAD: GemeenteId = parseGemeente('heuvelstad', toegestaan);
const KIND = TESTKINDEREN.kyona.persoonslijst;

const inwoner = (account: 'karolien' | 'karel', gemeente = VLIETDORP): Inwoner => ({
  id: `sub-${account}`,
  gemeente,
  rollen: ['inwoner'],
  bsn: parseBsn(TESTINWONERS[account].bsn),
});
const KAROLIEN = inwoner('karolien');
const KAREL = inwoner('karel');

let databases: GemeenteDatabases;
let beheer: Kysely<Schema>;
let kinderen: KinderenTonen;
let aanvragen: JeugdhulpAanvragen;
let eigen: EigenJeugdaanvragen;
let melden: MeldingIndienen;

beforeAll(async () => {
  databases = new GemeenteDatabases(configuratie);
  beheer = beheerdatabase('vlietdorp');
  await zetJeugdteam(beheer);
  const opslag = new JeugdOpslag(databases);
  const brp = new GesimuleerdeBrp(SYNTHETISCHE_BRP);
  const sleutels = new HmacKindsleutels('een synthetisch geheim van genoeg tekens');
  const toets = new KinderenToetsen(kiesGezagsbron({ GEZAGSBRON: 'nagebootst' }, databases), brp, opslag, randomUUID);
  kinderen = new KinderenTonen(toets, opslag, sleutels, () => nuAlsTijdstip());
  aanvragen = new JeugdhulpAanvragen(toets, opslag, sleutels, brp, () => nuAlsTijdstip(), randomUUID);
  eigen = new EigenJeugdaanvragen(toets, opslag, () => nuAlsTijdstip());
  melden = new MeldingIndienen(
    new ZaakOpslag(databases),
    new PersoonKoppelen(brp, randomUUID),
    randomUUID,
    () => nuAlsTijdstip(),
    'standaard',
  );
});

beforeEach(() => laatGezagsbronZeggen(beheer, KIND));

afterAll(async () => {
  if (beheer) await laatGezagsbronZeggen(beheer, KIND);
  await beheer?.destroy();
  await databases?.onModuleDestroy();
});

const sleutelVanKyona = async () => (await kinderen.toon(KAROLIEN))[0]?.sleutel ?? '';
const vraagAan = async (sleutel: string, wie = KAROLIEN, hulpvraag = 'Synthetische hulpvraag') =>
  aanvragen.vraagAan(wie, { kind: sleutel, voorziening: 'jeugdhulp-ambulant', hulpvraag, instemmingPortaal: false });
const personenMet = (bsn: string) =>
  databases.voor(VLIETDORP).selectFrom('persoon').select('id').where('bsn', '=', bsn).execute();
/** Een gereserveerd testnummer dat Vlietdorp nog niet als persoon kent; andere tests nemen er ook uit deze reeks (LES-0011). */
async function nieuwBsn(): Promise<Bsn> {
  const personen = await databases.voor(VLIETDORP).selectFrom('persoon').select('bsn').execute();
  const bekend = new Set(personen.map((p) => p.bsn));
  const nummer = vrijeTestnummers().find((n) => !bekend.has(n));
  if (nummer === undefined) throw new Error('Geen vrij testnummer meer in deze database; gooi het volume weg');
  return parseBsn(nummer);
}
const auditOver = (objectId: string, gemeente = VLIETDORP) =>
  databases
    .voor(gemeente)
    .selectFrom('audit')
    .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel', 'namens'])
    .where('object_id', '=', objectId)
    .orderBy('id')
    .execute();
const telAanvragen = async () =>
  Number(
    (
      await databases
        .voor(VLIETDORP)
        .selectFrom('jeugdaanvraag')
        .select((e) => e.fn.countAll().as('n'))
        .executeTakeFirstOrThrow()
    ).n,
  );

describe('Wmo en Jeugd naast elkaar', () => {
  it('een aanvraag jeugdhulp staat bij het Jeugdteam, met kind, ouder, vaststelling en audit namens het kind', async () => {
    const { id } = await vraagAan(await sleutelVanKyona());

    const db = databases.voor(VLIETDORP);
    const rij = await db.selectFrom('jeugdaanvraag').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
    expect(rij).toMatchObject({ team: TESTTEAM_JEUGD, weg: 'portaal', instemming_portaal_op: null });
    const [ouder] = await personenMet(KAROLIEN.bsn);
    const [jeugdige] = await personenMet(TESTKINDEREN.kyona.bsn);
    const rollen = await db
      .selectFrom('jeugdbetrokkenheid')
      .select(['rol', 'persoon'])
      .where('aanvraag', '=', id)
      .orderBy('rol')
      .execute();
    expect(rollen).toEqual([
      { rol: 'aanvrager', persoon: ouder?.id },
      { rol: 'jeugdige', persoon: jeugdige?.id },
    ]);
    const vast = await db.selectFrom('jeugdbevoegdheid').selectAll().where('aanvraag', '=', id).execute();
    expect(vast).toMatchObject([
      { handeling: 'aanvragen', antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'bevoegd' },
    ]);
    expect(await auditOver(id)).toEqual([
      {
        actor: ouder?.id,
        actortype: 'persoon',
        handeling: 'aanvragen',
        objecttype: 'jeugdaanvraag',
        doel: 'jeugdhulp aanvragen',
        namens: jeugdige?.id,
      },
    ]);
  });

  it('dezelfde ouder in beide domeinen is één persoon, en de twee zaken zien elkaar niet', async () => {
    const melding = await melden.indienen(KAROLIEN, {
      hulpvraag: 'Synthetische hulpvraag bij de Wmo',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: false,
    });
    const { id } = await vraagAan(await sleutelVanKyona());

    const personen = await personenMet(KAROLIEN.bsn);
    expect(personen).toHaveLength(1);
    const betrokken = await databases
      .voor(VLIETDORP)
      .selectFrom('betrokkenheid')
      .select(['persoon', 'rol'])
      .where('melding', '=', melding.id)
      .execute();
    expect(betrokken).toEqual([{ persoon: personen[0]?.id, rol: 'cliënt' }]);
    expect((await auditOver(melding.id)).every((r) => r.namens === null)).toBe(true);
    expect((await eigen.bekijk(KAROLIEN)).map((a) => a.id)).toContain(id);
    await expect(eigen.inzien(KAROLIEN, melding.id)).rejects.toBeInstanceOf(NietBeschikbaar);
    await expect(auditOver(id)).resolves.toHaveLength(2);
  });

  it('de medewerkers zien alleen hun eigen domein, ook wie in beide werkt (V-J21; JG-I6)', async () => {
    const run = randomUUID().slice(0, 8);
    const melding = await melden.indienen(KAROLIEN, {
      hulpvraag: 'Synthetische hulpvraag bij de Wmo',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: false,
    });
    const { id } = await vraagAan(await sleutelVanKyona());
    // Eén medewerker met alle vier de rollen in het token, teamleider en consulent in beide domeinen: wat ze ziet,
    // hangt per route af van het domein, niet van de som van haar rollen.
    const beide = {
      id: `u-beide-${run}`,
      gemeente: VLIETDORP,
      rollen: ['consulent', 'teamleider', 'jeugdconsulent', 'jeugdteamleider'],
    };
    const leden = [
      { team: 'standaard', rol: 'consulent' },
      { team: 'standaard', rol: 'teamleider' },
      { team: TESTTEAM_JEUGD, rol: 'jeugdconsulent' },
      { team: TESTTEAM_JEUGD, rol: 'jeugdteamleider' },
    ].map((l) => ({ ...l, medewerker: beide.id }));
    await beheer.insertInto('teamlid').values(leden).execute();
    try {
      const wmoOpslag = new MeldingOpslag(databases);
      const wmoTeams = new TeamOpslag(databases);
      const audit = new Audittrail(databases);
      const meldingInzien = new MeldingInzien(wmoOpslag, audit, () => vandaagInNederland(), wmoOpslag);
      const teamwerkvoorraad = new TeamwerkvoorraadBekijken(
        wmoTeams,
        wmoOpslag,
        audit,
        () => vandaagInNederland(),
        wmoOpslag,
        () => nuAlsTijdstip(),
      );
      const jeugd = new JeugdwerkOpslag(databases);
      const jeugdzaken = new JeugdzakenBehandelen(jeugd, () => nuAlsTijdstip());
      const jeugdwerk = new JeugdwerkVerdelen(jeugd, () => nuAlsTijdstip());

      expect((await wmoTeams.lidmaatschappenVan(VLIETDORP, beide.id)).map((l) => l.team)).toEqual([
        'standaard',
        'standaard',
      ]);
      const wmoLijst = JSON.stringify(await teamwerkvoorraad.voor(beide));
      expect(wmoLijst).toContain(melding.id);
      expect(wmoLijst).not.toContain(id);
      const jeugdLijst = await jeugdwerk.teams(beide);
      expect(jeugdLijst.map((t) => t.id)).toEqual([TESTTEAM_JEUGD]);
      expect(JSON.stringify(jeugdLijst)).toContain(id);
      expect(JSON.stringify(jeugdLijst)).not.toContain(melding.id);

      await jeugdwerk.wijsToe(beide, id, { van: null, naar: beide.id });
      await expect(jeugdzaken.inzien(beide, id)).resolves.toMatchObject({ id });
      // Een nummer van het andere domein bestaat niet, in beide richtingen.
      await expect(meldingInzien.inzien(beide, id)).rejects.toBeInstanceOf(MeldingNietGevonden);
      await expect(jeugdzaken.inzien(beide, melding.id)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
      await expect(jeugdwerk.wijsToe(beide, melding.id, { van: null, naar: beide.id })).rejects.toBeInstanceOf(
        JeugdaanvraagNietGevonden,
      );
    } finally {
      await beheer.deleteFrom('teamlid').where('medewerker', '=', beide.id).execute();
    }
  });

  it('Jeugd houdt de ouder en het kind vast als de Wmo iemand wil vernietigen (V-J22)', async () => {
    await vraagAan(await sleutelVanKyona());
    for (const bsn of [KAROLIEN.bsn, TESTKINDEREN.kyona.bsn]) {
      const [persoon] = await personenMet(bsn);
      await databases
        .voor(VLIETDORP)
        .transaction()
        .execute(async (trx) => expect(await persoonInGebruik(trx, persoon?.id ?? '')).toBe(true));
    }
  });

  it('Karel, zonder gezag, krijgt op alles hetzelfde als op iets dat niet bestaat, en er ontstaat niets (V-J5)', async () => {
    const sleutel = await sleutelVanKyona();
    const { id } = await vraagAan(sleutel);
    const voor = await telAanvragen();

    expect(await kinderen.toon(KAREL)).toEqual([]);
    for (const poging of [
      () => eigen.inzien(KAREL, id),
      () => eigen.inzien(KAREL, `JA-${randomUUID()}`),
      () => vraagAan(sleutel, KAREL),
    ]) {
      await expect(poging()).rejects.toEqual(new NietBeschikbaar());
    }
    expect(await telAanvragen()).toBe(voor);
    expect((await auditOver(id)).at(-1)).toMatchObject({
      handeling: 'raadplegen geweigerd',
      namens: (await personenMet(TESTKINDEREN.kyona.bsn))[0]?.id,
    });
  });

  it('eindigt het gezag of zwijgt de bron, dan is de aanvraag bij het volgende verzoek weg, en daarna weer terug (V-J4, V-J7)', async () => {
    const { id } = await vraagAan(await sleutelVanKyona());
    for (const zegt of [
      { antwoord: 'eenhoofdig ouderlijk gezag', gezagsdragers: [TESTINWONERS.karel.persoonslijst] },
      { antwoord: 'niet bereikbaar', gezagsdragers: [] },
    ] as const) {
      await laatGezagsbronZeggen(beheer, KIND, zegt);
      expect(await kinderen.toon(KAROLIEN)).toEqual([]);
      expect(await eigen.bekijk(KAROLIEN)).toEqual([]);
      await expect(eigen.inzien(KAROLIEN, id)).rejects.toBeInstanceOf(NietBeschikbaar);
    }
    const uitkomsten = await databases
      .voor(VLIETDORP)
      .selectFrom('jeugdbevoegdheid')
      .select('uitkomst')
      .where('aanvraag', '=', id)
      .where('handeling', '=', 'raadplegen')
      .orderBy('tijdstip')
      .execute();
    expect(uitkomsten.map((u) => u.uitkomst)).toEqual(['niet bevoegd', 'bron niet bereikbaar']);

    await laatGezagsbronZeggen(beheer, KIND);
    await expect(eigen.inzien(KAROLIEN, id)).resolves.toMatchObject({ id });
  });

  it('in Heuvelstad bestaan het kind en het nummer niet, en Vlietdorp merkt er niets van (V-J23)', async () => {
    const { id } = await vraagAan(await sleutelVanKyona());
    const daar = inwoner('karolien', HEUVELSTAD);

    expect(await kinderen.toon(daar)).toEqual([]);
    await expect(eigen.inzien(daar, id)).rejects.toBeInstanceOf(NietBeschikbaar);
    expect(await auditOver(id, HEUVELSTAD)).toMatchObject([{ handeling: 'raadplegen geweigerd', namens: null }]);
    expect(await auditOver(id)).toHaveLength(1);
  });

  it('melden en twee keer aanvragen tegelijk: alles slaagt, met één persoon per BSN', async () => {
    const sleutel = await sleutelVanKyona();
    const melding = { voor: 'zichzelf' } as const;
    await Promise.all([
      vraagAan(sleutel),
      vraagAan(sleutel),
      melden.indienen(KAROLIEN, { hulpvraag: 'Synthetische hulpvraag', melding, instemmingPortaal: false }),
    ]);

    expect(await personenMet(KAROLIEN.bsn)).toHaveLength(1);
    expect(await personenMet(TESTKINDEREN.kyona.bsn)).toHaveLength(1);
  });

  it('maken Wmo en Jeugd dezelfde nieuwe persoon tegelijk aan, dan vindt de tweede poging hem (RG2)', async () => {
    const bsn = await nieuwBsn();
    const gegevens = await new GesimuleerdeBrp(SYNTHETISCHE_BRP).bevraag(VLIETDORP, KAREL.bsn);
    // De twee transacties wachten op elkaar bij de BRP: dan heeft geen van beide de persoon gevonden.
    let bezig = 0;
    let door = () => {};
    const samen = new Promise<void>((ok) => (door = ok));
    const brp = {
      bevraag: async () => {
        if ((bezig += 1) === 2) door();
        await samen;
        return gegevens;
      },
    };
    const koppel = (opslag: Koppelopslag) =>
      koppelOpBsn({ brp, nieuwId: randomUUID }, VLIETDORP, opslag, { bsn, herkomst: 'digid' });
    const [wmo, jeugd] = await Promise.all([
      metNieuwePoging(new ZaakOpslag(databases), VLIETDORP, koppel),
      metNieuwePogingBijBotsing(new JeugdOpslag(databases), VLIETDORP, koppel),
    ]);

    expect(jeugd.persoon).toBe(wmo.persoon);
    expect([wmo.nieuw, jeugd.nieuw].sort()).toEqual([false, true]);
    expect(await personenMet(bsn)).toEqual([{ id: wmo.persoon }]);
  });

  const voorkeurenVan = async (bsn: Bsn) =>
    databases
      .voor(VLIETDORP)
      .selectFrom('kennisgevingvoorkeur')
      .select(['adres', 'wil_kennisgeving'])
      .where('persoon', '=', (await personenMet(bsn))[0]?.id ?? '')
      .orderBy('tijdstip')
      .execute();
  /** Een ouder die Vlietdorp nog niet kent, met het gezag over Kyona. */
  const nieuweOuder = async (run: string) => {
    const opslag = new JeugdOpslag(databases);
    const bsn = await nieuwBsn();
    const wie: Inwoner = { ...KAROLIEN, id: `sub-nieuw-${run}`, bsn };
    const vlietdorp = SYNTHETISCHE_BRP['vlietdorp'];
    const karolien = vlietdorp?.[KAROLIEN.bsn];
    if (vlietdorp === undefined || karolien === undefined) throw new Error('Karolien staat niet in de testset');
    const brp = new GesimuleerdeBrp({ vlietdorp: { ...vlietdorp, [bsn]: karolien } });
    const vanKyona = {
      kind: parseBsn(TESTKINDEREN.kyona.bsn),
      antwoord: 'eenhoofdig ouderlijk gezag',
      gezagsdragers: [bsn],
      inOnderzoek: false,
    } as const;
    const bron: Gezagsbron = {
      naam: 'nagebootste gezagsbron',
      gezagOver: async () => vanKyona,
      kinderenVan: async () => [vanKyona],
    };
    const sleutels = new HmacKindsleutels('een synthetisch geheim van genoeg tekens');
    const toets = new KinderenToetsen(bron, brp, opslag, randomUUID);
    const [kind] = await new KinderenTonen(toets, opslag, sleutels, () => nuAlsTijdstip()).toon(wie);
    const bijJeugd = new JeugdhulpAanvragen(toets, opslag, sleutels, brp, () => nuAlsTijdstip(), randomUUID);
    const bijDeWmo = new MeldingIndienen(
      new ZaakOpslag(databases),
      new PersoonKoppelen(brp, randomUUID),
      randomUUID,
      () => nuAlsTijdstip(),
      'standaard',
    );
    const inzendingen = { jeugd: randomUUID(), wmo: randomUUID() };
    return {
      wie,
      vraagAan: (emailadres: string) =>
        bijJeugd.vraagAan(wie, {
          kind: kind?.sleutel ?? '',
          voorziening: 'jeugdhulp-ambulant',
          hulpvraag: 'Synthetische hulpvraag',
          instemmingPortaal: true,
          inzending: inzendingen.jeugd,
          emailadres,
        }),
      meld: (emailadres?: string, inzending = inzendingen.wmo) =>
        bijDeWmo.indienen(wie, {
          hulpvraag: 'Synthetische hulpvraag',
          melding: { voor: 'zichzelf', inzending, emailadres },
          instemmingPortaal: true,
        }),
    };
  };

  /** Tot een verbinding in deze gemeentedatabase op een advisory lock wacht. */
  const totIemandOpEenSlotWacht = async (): Promise<void> => {
    for (const tot = Date.now() + 4_000; Date.now() < tot;) {
      const { rows } = await sql<{ wacht: boolean }>`
        select exists (select from pg_locks l join pg_database d on d.oid = l.database
          where d.datname = current_database() and l.locktype = 'advisory' and not l.granted) as wacht`.execute(beheer);
      if (rows[0]?.wacht === true) return;
      await new Promise((klaar) => setTimeout(klaar, 20));
    }
    throw new Error('Niemand wacht op een slot');
  };

  it('het e-mailadres bij de eerste melding of aanvraag geldt daarna voor beide domeinen (R-021; ADR-0031, ADR-0046)', async () => {
    const run = randomUUID().slice(0, 8);
    for (const [eerst, daarna] of [
      ['vraagAan', 'meld'],
      ['meld', 'vraagAan'],
    ] as const) {
      const ouder = await nieuweOuder(run);
      const adres = `${eerst}.${run}@example.org`;
      const eerste = await ouder[eerst](adres);
      expect(await voorkeurenVan(ouder.wie.bsn)).toEqual([{ adres, wil_kennisgeving: true }]);
      const [persoon] = await personenMet(ouder.wie.bsn);
      expect(await auditOver(persoon?.id ?? '')).toContainEqual(
        expect.objectContaining({
          actor: persoon?.id,
          handeling: 'kennisgeving instellen',
          objecttype: 'kennisgeving',
        }),
      );

      // Dezelfde inzending met hetzelfde adres is een herhaling; met een ander adres is het iets anders.
      expect(await ouder[eerst](adres)).toEqual(eerste);
      await expect(ouder[eerst](`tikfout.${adres}`)).rejects.toBeInstanceOf(InzendingAlOntvangen);
      // In het andere domein blijft de keuze van de eerste keer gelden, en is een herhaling gewoon een herhaling.
      const tweede = await ouder[daarna](`later.${adres}`);
      expect(await ouder[daarna](`later.${adres}`)).toEqual(tweede);
      expect(await voorkeurenVan(ouder.wie.bsn)).toEqual([{ adres, wil_kennisgeving: true }]);
    }
  });

  it('de eerste keuze voor de mail blijft gelden, ook als een tweede tegelijk binnenkomt (R-021; ADR-0031)', async () => {
    const run = randomUUID().slice(0, 8);
    const eerste = { adres: `eerste.${run}@example.org`, wil_kennisgeving: true };
    const afgemeld = { adres: null, wil_kennisgeving: false };
    const adres = `tweede.${run}@example.org`;
    const zaken = new ZaakOpslag(databases);
    const berichtopslag = new BerichtOpslag(databases);
    const berichten = new Berichten(new PortaalOpslag(databases), berichtopslag, () => nuAlsTijdstip());
    type Ouder = Awaited<ReturnType<typeof nieuweOuder>>;
    const metAdres = (ouder: Ouder, persoon: string, tijdens: () => Promise<void>) =>
      zaken.binnen(VLIETDORP, async (opslag) => {
        await legEersteVoorkeurVast(opslag, ouder.wie, persoon, eerste.adres, nuAlsTijdstip());
        await tijdens();
      });
    const metAfmelding = (_: Ouder, persoon: string, tijdens: () => Promise<void>) =>
      berichtopslag.binnen(VLIETDORP, async (opslag) => {
        await opslag.vergrendelVoorkeur(persoon);
        await opslag.voegVoorkeurToe(persoon, { adres: null, wilKennisgeving: false }, nuAlsTijdstip());
        await tijdens();
      });

    for (const [eerst, daarna, verwacht] of [
      [metAdres, (o: Ouder) => o.vraagAan(adres), [eerste]],
      [metAdres, (o: Ouder) => o.meld(adres), [eerste]],
      [metAfmelding, (o: Ouder) => o.meld(adres), [afgemeld]],
      // Wie onder Berichten zelf kiest, kiest altijd als laatste.
      [metAdres, (o: Ouder) => berichten.stelIn(o.wie, { wilKennisgeving: false }), [eerste, afgemeld]],
    ] as const) {
      const ouder = await nieuweOuder(run);
      // De gemeente kent deze ouder al, zonder keuze voor de mail.
      await ouder.meld(undefined, randomUUID());
      const persoon = (await personenMet(ouder.wie.bsn))[0]?.id ?? '';
      expect(await voorkeurenVan(ouder.wie.bsn)).toEqual([]);

      let tweede: Promise<unknown> = Promise.resolve();
      await eerst(ouder, persoon, async () => {
        tweede = daarna(ouder);
        tweede.catch(() => {});
        await Promise.race([tweede, totIemandOpEenSlotWacht()]);
      });
      await tweede;

      expect(await voorkeurenVan(ouder.wie.bsn)).toEqual(verwacht);
    }
  });

  it('een fout uit de database noemt geen BSN en geen hulpvraag (JG-I9)', async () => {
    const opslag = new JeugdOpslag(databases);
    const fout = await opslag
      .binnen(VLIETDORP, (o) =>
        o.voegAanvraagToe({
          id: `JA-${randomUUID()}`,
          team: 'bestaat-niet',
          ontvangenOp: '2027-02-08T09:15:00.000Z',
          datumVanOntvangst: '2027-02-08' as never,
          voorziening: 'jeugdhulp-ambulant',
          hulpvraag: `MERKWOORD ${KAROLIEN.bsn}`,
          instemmingPortaalOp: null,
        }),
      )
      .catch((f: unknown) => f);

    expect(String(fout)).toBe('Error: Databasefout in de opslag van Jeugd: 23503 jeugdaanvraag_team_fkey');
    expect((fout as Error).cause).toBeUndefined();
  });
});

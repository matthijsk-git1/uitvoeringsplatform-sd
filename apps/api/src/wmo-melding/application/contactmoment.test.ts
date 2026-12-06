import { describe, expect, it } from 'vitest';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { AlGeregistreerd, ContactmomentRegistreren, ContactmomentVastleggen } from './contactmoment.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import { MeldingIndienen } from './melding-indienen.js';
import { PersoonKoppelen } from './persoon-koppelen.js';
import { ContactmomentTegelijkGeregistreerd, metNieuwePoging, type Transacties } from './zaakopslag.js';
import { KEES_GEGEVENS, TESTBSN_A, TESTBSN_ONBEKEND } from '../../testhulp/bsn.testhulp.js';

// Golden cases GC-033, GC-034 en GC-035: het contactmoment (R-019; R-VB2 en de besluiten voor de bouw in
// besluiten-briefing-b.md). Gemeente Vlietdorp; ID's synthetisch [A]. Fatima is C-15, de collega C-20. Kees
// de Hoop is P-1, met `BSN-A` (het BSN van de eerste testinwoner), en is bij de gemeente bekend. Tijden in UTC:
// 2026-11-20 14:00 Nederlandse tijd is 13:00 UTC (wintertijd).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const BSN_A = parseBsn(TESTBSN_A);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
const VRIJDAG = '2026-11-20T13:00:00.000Z';
const MAANDAG = '2026-11-23T08:00:00.000Z';

function opzet() {
  const opslag = new GeheugenZaakopslag();
  opslag.personen = [
    {
      id: 'P-1',
      bsn: BSN_A,
      bsnHerkomst: 'H-0',
      ...KEES_GEGEVENS,
      gegevensHerkomst: 'H-0',
    },
  ];
  const volgende = volgnummers('K-1', 'M-1', 'H-1', 'H-2', 'H-3');
  let nu = VRIJDAG;
  const klok = () => nu;
  const verdeeld: { gemeente: GemeenteId; melding: string }[] = [];
  const koppelen = new PersoonKoppelen(new GesimuleerdeBrp({}), volgende);
  return {
    opslag,
    zet: (tijdstip: string) => void (nu = tijdstip),
    vastleggen: new ContactmomentVastleggen(opslag, klok, volgende),
    registreren: new ContactmomentRegistreren(
      opslag,
      koppelen,
      volgende,
      klok,
      'standaard',
      async (gemeente, melding) => {
        verdeeld.push({ gemeente, melding });
      },
    ),
    melden: new MeldingIndienen(opslag, koppelen, volgende, klok, 'standaard'),
    verdeeld,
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

describe('het contactmoment (golden cases GC-033 t/m GC-035)', () => {
  it('GC-033: een anonieme vraag over de buurtkamer wordt contactmoment K-1: geen melding, geen termijn, geen persoon, geen audit', async () => {
    const { opslag, vastleggen } = opzet();

    const vastgelegd = await vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening' });

    expect(vastgelegd).toEqual({
      soort: 'contactmoment',
      id: 'K-1',
      kanaal: 'telefoon',
      onderwerp: 'algemene voorziening',
      tijdstip: VRIJDAG,
      aanPersoon: false,
    });
    // Geen melding, dus ook geen meldingsdatum, onderzoekstermijn of plangelegenheid, en niets in de werkvoorraad.
    expect(opslag.meldingen).toEqual([]);
    const [k1] = opslag.contactmomenten;
    expect(k1?.persoon).toBeNull();
    const persoonsgegevens = ['naam', 'BSN', 'bsn', 'adres', 'telefoonnummer', 'e-mailadres', 'meldingsdatum'];
    expect(Object.keys(k1 ?? {}).filter((veld) => persoonsgegevens.includes(veld))).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  it('GC-034: K-1 van vrijdag 2026-11-20 was al een melding; C-20 registreert M-1 op maandag: meldingsdatum 2026-11-20', async () => {
    const t = opzet();
    await t.vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_A });
    t.zet(MAANDAG);

    const geregistreerd = await t.registreren.registreer(C20, 'K-1');

    expect(geregistreerd.melding).toBe('M-1');
    expect(geregistreerd.meldingsdatum).toBe('2026-11-20');
    expect(geregistreerd.bevestiging.persoonlijkPlan.totEnMet).toBe('2026-11-27');
    expect(geregistreerd.bevestiging.onderzoek.einddatum).toBe('2027-01-04');
    expect(t.opslag.meldingen.map((m) => [m.id, m.meldingsdatum, m.ontvangenOp])).toEqual([
      ['M-1', '2026-11-20', VRIJDAG],
    ]);
    expect(t.opslag.betrokkenheden.map((b) => [b.melding, b.persoon, b.rol])).toEqual([['M-1', 'P-1', 'cliënt']]);
    expect(t.verdeeld).toEqual([{ gemeente: vlietdorp, melding: 'M-1' }]);
    expect(t.opslag.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objecttype, a.regel.doel])).toEqual([
      ['C-15', 'contactmoment vastleggen', 'contactmoment', 'contact vastleggen'],
      ['koppelen', 'koppelen', 'persoon', 'persoon koppelen'],
      ['C-20', 'registreren als melding', 'melding', 'melding ontvangen'],
    ]);
  });

  it('GC-035: eerst een informatievraag (K-1), maandag een echte melding M-1 in het portaal: meldingsdatum 2026-11-23', async () => {
    const t = opzet();
    const k1 = await t.vastleggen.vastleggen(C15, {
      kanaal: 'telefoon',
      onderwerp: 'algemene voorziening',
      bsn: BSN_A,
    });
    t.zet(MAANDAG);

    const ingediend = await t.melden.indienen(
      { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: BSN_A },
      { hulpvraag: 'Synthetisch: ik krijg het huishouden niet meer rond.', melding: { voor: 'zichzelf' } },
    );

    expect(ingediend.id).toBe('M-1');
    expect(ingediend.meldingsdatum).toBe('2026-11-23');
    expect(ingediend.bevestiging.persoonlijkPlan.totEnMet).toBe('2026-11-30');
    expect(ingediend.bevestiging.onderzoek.einddatum).toBe('2027-01-04');
    // K-1 blijft een contactmoment: niet aan M-1 gekoppeld, niet in de werkvoorraad.
    expect(t.opslag.contactmomenten.map((k) => [k.id, k.persoon])).toEqual([['K-1', 'P-1']]);
    expect(t.opslag.contactmomentmeldingen.size).toBe(0);
    expect((await t.opslag.binnen(vlietdorp, (o) => o.contactmoment('K-1')))?.melding).toBeNull();
    expect([k1.soort, k1.aanPersoon]).toEqual(['contactmoment', true]);
  });
});

describe('na registreren als melding een bericht, als de cliënt al instemde (besluit 10; #274; V-KG3, V-KG4)', () => {
  it('V-KG3: Kees stemde eerder in; de ontvangstbevestiging komt als bericht, toegankelijk op het moment van registreren', async () => {
    const t = opzet();
    t.opslag.instemmingen.push({ persoon: 'P-1', tijdstip: '2026-11-01T09:00:00.000Z' });
    await t.vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_A });
    t.zet(MAANDAG);

    const geregistreerd = await t.registreren.registreer(C20, 'K-1');

    expect(t.opslag.berichten).toEqual([
      {
        id: expect.stringMatching(/^B-/),
        persoon: 'P-1',
        melding: 'M-1',
        soort: 'ontvangstbevestiging',
        inhoud: geregistreerd.bevestiging,
        toegankelijkOp: MAANDAG,
      },
    ]);
    // De datums volgen de meldingsdatum van het contactmoment (besluit B4), zoals GC-034.
    expect(t.opslag.berichten[0]!.inhoud.persoonlijkPlan.totEnMet).toBe('2026-11-27');
    expect(t.opslag.berichten[0]!.inhoud.onderzoek.einddatum).toBe('2027-01-04');
    // Een eigen ID, niet afgeleid van de melding (KG11).
    expect(t.opslag.berichten[0]!.id).not.toContain('M-1');
    // Geen eigen auditregel en geen nieuwe instemming.
    expect(t.opslag.audit.map((a) => a.regel.handeling)).toEqual([
      'contactmoment vastleggen',
      'koppelen',
      'registreren als melding',
    ]);
    expect(t.opslag.instemmingen).toHaveLength(1);
  });

  it('V-KG4: zonder instemming geen bericht, en registreren vraagt er niet om', async () => {
    const t = opzet();
    await t.vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_A });
    t.zet(MAANDAG);

    await t.registreren.registreer(C20, 'K-1');

    expect(t.opslag.meldingen.map((m) => m.id)).toEqual(['M-1']);
    expect(t.opslag.berichten).toEqual([]);
    expect(t.opslag.instemmingen).toEqual([]);
  });

  it('een geweigerde registratie maakt geen bericht, ook met instemming', async () => {
    const t = opzet();
    t.opslag.instemmingen.push({ persoon: 'P-1', tijdstip: '2026-11-01T09:00:00.000Z' });
    await t.vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_A });
    await t.registreren.registreer(C20, 'K-1');

    await fout(t.registreren.registreer(C20, 'K-1'));

    expect(t.opslag.berichten).toHaveLength(1);
  });
});

describe('het contactmoment: randgevallen (R-019)', () => {
  it('een BSN dat de gemeente niet kent: 422 met een auditregel; niets vastgelegd en geen nieuwe persoon', async () => {
    const { opslag, vastleggen } = opzet();

    const weigering = await fout(
      vastleggen.vastleggen(C15, {
        kanaal: 'telefoon',
        onderwerp: 'algemene voorziening',
        bsn: parseBsn(TESTBSN_ONBEKEND),
      }),
    );

    expect(statusVoorWeigering(weigering)).toBe(422);
    expect(String(weigering)).not.toContain(TESTBSN_ONBEKEND);
    expect(opslag.contactmomenten).toEqual([]);
    expect(opslag.personen.map((p) => p.id)).toEqual(['P-1']);
    expect(opslag.audit.map((a) => a.regel.handeling)).toEqual(['contactmoment vastleggen geweigerd']);
  });

  it('een onbekend kanaal of onderwerp: 422; anoniem zonder auditregel', async () => {
    const { opslag, vastleggen } = opzet();

    expect(
      statusVoorWeigering(
        await fout(vastleggen.vastleggen(C15, { kanaal: 'brief', onderwerp: 'algemene voorziening' })),
      ),
    ).toBe(422);
    expect(
      statusVoorWeigering(await fout(vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'traplift' }))),
    ).toBe(422);
    expect(opslag.audit).toEqual([]);
  });

  it('registreren: een anoniem contactmoment 422, een onbekend 404, een tweede keer 409; elk met een auditregel', async () => {
    const t = opzet();
    await t.vastleggen.vastleggen(C15, { kanaal: 'balie', onderwerp: 'algemene voorziening' });

    expect(statusVoorWeigering(await fout(t.registreren.registreer(C20, 'K-1')))).toBe(422);
    expect(statusVoorWeigering(await fout(t.registreren.registreer(C20, 'K-9')))).toBe(404);
    expect(t.opslag.meldingen).toEqual([]);

    const t2 = opzet();
    await t2.vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_A });
    await t2.registreren.registreer(C20, 'K-1');
    const nogEens = await fout(t2.registreren.registreer(C20, 'K-1'));
    expect(nogEens).toBeInstanceOf(AlGeregistreerd);
    expect(statusVoorWeigering(nogEens)).toBe(409);
    expect(t2.opslag.meldingen).toHaveLength(1);
    expect(t.opslag.audit.map((a) => [a.regel.handeling, a.regel.objectId])).toEqual([
      ['registreren als melding geweigerd', 'K-1'],
      ['registreren als melding geweigerd', 'K-9'],
    ]);
  });

  it('twee keer tegelijk registreren: de tweede botst, probeert opnieuw en krijgt 409 met één auditregel (ADR-0033)', async () => {
    const t = opzet();
    await t.vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_A });
    // C-15 registreert K-1 als melding M-0, net nadat C-20 het las en voordat C-20 schrijft.
    t.opslag.tegelijkGeregistreerd.set('K-1', { melding: 'M-0', door: 'C-15', tijdstip: MAANDAG });
    t.zet(MAANDAG);

    const weigering = await fout(t.registreren.registreer(C20, 'K-1'));

    expect(weigering).toBeInstanceOf(AlGeregistreerd);
    expect(statusVoorWeigering(weigering)).toBe(409);
    expect(t.opslag.contactmomentmeldingen.get('K-1')?.melding).toBe('M-0');
    // De eerste poging van C-20 rolde helemaal terug: geen melding, geen cliënt, geen verdeling.
    expect(t.opslag.meldingen).toEqual([]);
    expect(t.opslag.betrokkenheden).toEqual([]);
    expect(t.verdeeld).toEqual([]);
    expect(
      t.opslag.audit.filter((a) => a.regel.actor === 'C-20').map((a) => [a.regel.handeling, a.regel.objectId]),
    ).toEqual([['registreren als melding geweigerd', 'K-1']]);
  });

  it('metNieuwePoging: bij een botsing precies één nieuwe poging; een andere fout niet opnieuw (ADR-0033)', async () => {
    const tellend = (fout: Error) => {
      let pogingen = 0;
      const transacties: Transacties = {
        binnen: async () => {
          pogingen += 1;
          throw fout;
        },
      };
      return { transacties, pogingen: () => pogingen };
    };
    const botsing = tellend(new ContactmomentTegelijkGeregistreerd());
    await expect(metNieuwePoging(botsing.transacties, vlietdorp, async () => 'klaar')).rejects.toBeInstanceOf(
      ContactmomentTegelijkGeregistreerd,
    );
    expect(botsing.pogingen()).toBe(2);

    const anders = tellend(new Error('Databasefout in de zaakopslag: 23505 contactmomentmelding_melding_key'));
    await expect(metNieuwePoging(anders.transacties, vlietdorp, async () => 'klaar')).rejects.toThrow('Databasefout');
    expect(anders.pogingen()).toBe(1);
  });

  it('een vormfout met een geldig BSN (#261): één auditregel van de weigering, zonder het BSN; niets vastgelegd', async () => {
    const { opslag, vastleggen } = opzet();

    await vastleggen.weigerVormMetBsn(C15);

    expect(opslag.contactmomenten).toEqual([]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'contactmoment vastleggen geweigerd',
        objecttype: 'contactmoment',
        objectId: 'K-1',
        doel: 'contact vastleggen',
      },
    ]);
    expect(opslag.audit.map((a) => a.gemeente)).toEqual([vlietdorp]);
    const teamleider = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };
    await expect(vastleggen.weigerVormMetBsn(teamleider)).rejects.toThrow('Geen consulent');
    expect(opslag.audit).toHaveLength(1);
  });

  it('zonder de rol consulent geen contactmoment', async () => {
    const { vastleggen } = opzet();
    const teamleider = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };

    await expect(
      vastleggen.vastleggen(teamleider, { kanaal: 'telefoon', onderwerp: 'algemene voorziening' }),
    ).rejects.toThrow('Geen consulent');
  });

  it('zonder de rol consulent ook niet registreren als melding: geweigerd, niets geschreven (#302)', async () => {
    const t = opzet();
    await t.vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_A });
    const auditVoor = [...t.opslag.audit];
    const teamleider = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };
    const inwoner = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'] };

    await expect(t.registreren.registreer(teamleider, 'K-1')).rejects.toThrow('Geen consulent');
    await expect(t.registreren.registreer(inwoner, 'K-1')).rejects.toThrow('Geen consulent');
    expect(t.opslag.meldingen).toEqual([]);
    expect(t.opslag.audit).toEqual(auditVoor);
  });
});

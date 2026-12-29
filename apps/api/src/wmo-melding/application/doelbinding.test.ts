import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Lidmaatschap } from '../domain/team.js';
import { MeldingInzien, MeldingNietGevonden } from './melding-inzien.js';
import type { MeldingGegevens } from './poorten.js';
import { GeenTeamleider, TEAMWERKVOORRAAD_VELDEN, TeamwerkvoorraadBekijken } from './teamwerkvoorraad-bekijken.js';
import { geenOpenKennisgevingen } from './open-kennisgevingen.testhulp.js';

// Golden cases GC-016 t/m GC-018: doelbinding voor teamleider en consulent (R-005, ADR-0024 P6).
// Synthetische gegevens uit de cases; vaste peildatum.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const peildatum = kalenderdatum('2026-10-21');
const ruben = { id: 'MEDEWERKER-2', gemeente: vlietdorp, rollen: ['teamleider'] };
const fatima = { id: 'MEDEWERKER-1', gemeente: vlietdorp, rollen: ['consulent'] };

// P-1 met rol `cliënt` bij M-1. Een adapter die per ongeluk de persoon meelevert, mag niets
// doorgeven: de use case kiest de velden zelf.
const P1 = {
  naam: 'Kees de Hoop',
  bsn: 'BSN-A',
  geboortedatum: '1967-04-19',
  adres: "Groenewegje 135, 2515LR 's-Gravenhage",
  hulpvraag: 'Synthetische hulpvraag over hulp in het huishouden',
  verslag: 'VERSLAG-1: synthetisch verslag',
};
const m1 = {
  id: 'M-1',
  zaaknummer: '2027-000001',
  meldingsdatum: '2026-10-19',
  toegewezenAan: 'MEDEWERKER-1',
  status: 'nieuw',
  team: 'TEAM-1',
  cliënt: P1,
} as MeldingGegevens;

function opzet(lidmaatschappen: Record<string, Lidmaatschap[]>) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const teams = {
    lidmaatschappenVan: async (_gemeente: GemeenteId, medewerker: string) => lidmaatschappen[medewerker] ?? [],
  };
  const lezer = {
    signaalgrenzen: async () => [],
    toegewezenAan: async () => [m1],
    haal: async (_gemeente: GemeenteId, id: string) => (id === m1.id ? m1 : undefined),
    bijTeams: async (_gemeente: GemeenteId, gevraagd: readonly string[]) => (gevraagd.includes(m1.team) ? [m1] : []),
  };
  const schrijver = {
    schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
  };
  return {
    audit,
    teamwerkvoorraad: new TeamwerkvoorraadBekijken(
      teams,
      lezer,
      schrijver,
      () => peildatum,
      geenOpenKennisgevingen,
      () => '2026-11-16T09:00:00.000Z',
    ),
    inzien: new MeldingInzien(lezer, schrijver, () => peildatum, {
      inhoud: async () => ({
        cliënt: null,
        reactietijden: [],
        correctietijden: [],
        documenttijden: [],
        hulpvraag: null,
        eersteVerstrekking: null,
        toewijzingen: [],
        taken: [],
      }),
    }),
  };
}

const rubenLeidtTeam1 = { 'MEDEWERKER-2': [{ team: 'TEAM-1', rol: 'teamleider' as const }] };

describe('doelbinding: teamleider en consulent (golden cases GC-016 t/m GC-018)', () => {
  // Sinds R-027 (besluit 8 van briefing E) staat de naam van de lopende termijn erbij, als tiende veld `termijn`;
  // zonder aanvraag is dat `onderzoekstermijn`. GC-016 noemt de tien velden sinds 2026-12-20,
  // als elfde het `zaaknummer` sinds 2026-12-25 (R-051) als twaalfde `wachtOp` sinds 2026-12-26 (R-004), en
  // als dertiende `waaromBijTeam` sinds 2026-12-29 (R-082).
  it('GC-016: de teamwerkvoorraad toont alleen de vaste velden, met één auditregel per melding', async () => {
    const { teamwerkvoorraad, audit } = opzet(rubenLeidtTeam1);

    const resultaat = await teamwerkvoorraad.voor(ruben, peildatum);

    expect(resultaat.meldingen).toHaveLength(1);
    const [regel] = resultaat.meldingen;
    expect(Object.keys(regel ?? {}).sort()).toEqual(
      [
        'id',
        'zaaknummer',
        'meldingsdatum',
        'status',
        'termijn',
        'einddatum',
        'termijnstatus',
        'resterendeDagen',
        'uitleg',
        'team',
        'toegewezenAan',
        'wachtOp',
        'waaromBijTeam',
      ].sort(),
    );
    expect([...TEAMWERKVOORRAAD_VELDEN].sort()).toEqual(Object.keys(regel ?? {}).sort());
    expect(regel).toMatchObject({
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-10-19',
      status: 'nieuw',
      termijn: 'onderzoekstermijn',
      einddatum: '2026-11-30',
      // R-002: meer dan 14 dagen is ruim; de case toetst alleen dat het veld er is.
      termijnstatus: 'ruim',
      resterendeDagen: 40,
      team: 'TEAM-1',
      toegewezenAan: 'MEDEWERKER-1',
      wachtOp: 'consulent',
    });
    expect(regel?.uitleg).toContain('zes weken na de melding');

    const response = JSON.stringify(resultaat);
    for (const gegeven of [P1.naam, 'BSN-A', P1.geboortedatum, P1.adres, P1.hulpvraag, 'VERSLAG-1']) {
      expect(response).not.toContain(gegeven);
    }

    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'MEDEWERKER-2',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'termijnen bewaken',
        },
      },
    ]);
    expect(JSON.stringify(audit)).not.toContain('BSN-A');
  });

  it('GC-017: de teamleider mag M-1 niet inhoudelijk inzien: geweigerd, met een auditregel', async () => {
    const { inzien, audit } = opzet(rubenLeidtTeam1);

    const poging = inzien.inzien(ruben, 'M-1', peildatum);

    // De route maakt van MeldingNietGevonden een 404 zonder inhoud (ADR-0015, ADR-0020).
    await expect(poging).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'MEDEWERKER-2',
          actortype: 'medewerker',
          handeling: 'raadplegen geweigerd',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'onderzoek',
        },
      },
    ]);
    expect(JSON.stringify(audit)).not.toContain('BSN-A');
  });

  it('GC-018: de consulent mag de teamwerkvoorraad niet opvragen: geweigerd zonder auditregel', async () => {
    const { teamwerkvoorraad, audit } = opzet({ 'MEDEWERKER-1': [{ team: 'TEAM-1', rol: 'consulent' }] });

    // De route maakt van GeenTeamleider een 403 (besluiten-teamleider T6), zonder rijen van M-1.
    const fout = await teamwerkvoorraad.voor(fatima, peildatum).catch((e: unknown) => e);
    expect(fout).toBeInstanceOf(GeenTeamleider);
    expect(JSON.stringify(fout) + String(fout)).not.toContain('M-1');
    expect(audit).toEqual([]);
  });
});

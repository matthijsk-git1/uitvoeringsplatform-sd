import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, isFalse, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AuditOverBeheer,
  BeeindigLidmaatschap,
  type Beheerobject,
  BekijkDeLaatsteWijzigingen,
  BekijkDeTeams,
  ConsulentenVanEenEigenTeam,
  GeschiedenisVanTeam,
  HeeftElkeBeheerregelEenTijdstip,
  IsLid,
  LaatsteWijziging,
  LedenZoalsDeBeheerderZeZag,
  MaakEenTeam,
  MerkDeAudittrailBij,
  NaamVanHetTeam,
  type Merkplek,
  NaamBijDeLaatsteWijziging,
  NaamVanDieMedewerker,
  NaamswijzigingenVanDieMedewerker,
  ProbeerEenTeamZonderNaamAanTeMaken,
  ProbeerLidmaatschapTeBeeindigen,
  ProbeerLidToeTeVoegen,
  ProbeerNieuweMeldingenTeLatenBinnenkomen,
  ProbeerTeHernoemen,
  RedenVanDeWeigering,
  TeamVolgensDeGemeente,
  TeamsDieDeBeheerderZag,
  VoegEenMedewerkerToe,
  VoegLidToe,
  WasLidTotBeeindigd,
  WijzigDeNaamVanDieMedewerker,
  ZorgDatHijBekendIs,
} from '../dsl/beheer.ts';
import { NieuweAuditregelsVan } from '../dsl/contactmoment.ts';
import type { Teamrol } from '../dsl/poorten.ts';
import { LegVast, ProbeerMeldingTeBekijken } from '../dsl/werkvoorraad.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor beheer.feature (R-005, R-023; ADR-0035). Alleen de DSL; geen HTTP of database. De stappen kijken alleen
// naar de teams en medewerkers van dit scenario (LES-0011). Een poging die kan worden geweigerd, merkt eerst de
// audittrail: de weigering van een team zonder naam heeft geen ID in het antwoord, en "niets over" telt alleen wat er
// na de poging bij kwam.

/** Het doel van het beheer van teams en medewerkers (R-005, ADR-0035). */
const DOEL = 'toegang inrichten';
/** Waar nieuwe meldingen binnenkomen is inrichting, geen toegang (R-005; ADR-0035, aanvulling 2026-12-25). */
const DOEL_INRICHTING = 'inrichting beheren';

/** Welke handeling de API in de audit zet, met `geweigerd` erachter bij een weigering (teams-beheren.ts). */
const HANDELING = {
  aanmaken: 'team aanmaken',
  hernoemen: 'team hernoemen',
  toevoegen: 'lid toevoegen',
  beeindigen: 'lidmaatschap beeindigen',
  ontvangen: 'ontvangend team kiezen',
} as const;

const ROL = '(consulent|teamleider)';

/** Vlak voor een poging: onthoudt wat er geprobeerd wordt en merkt de audittrail waar de poging over gaat. */
async function probeer(wie: string, waar: Merkplek, handeling: string): Promise<void> {
  laatste.consulent = wie;
  laatste.poging = 'beheer';
  laatste.beheerhandeling = handeling;
  await actorCalled(TESTBEHEER).attemptsTo(MerkDeAudittrailBij(waar));
}

Given('beheerder {string} werkt voor gemeente {string}', (beheerder: string, gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LegVast(beheerder, gemeente)),
);

// --- Wat een beheerder ziet ---

When('{string} de teams bekijkt', (beheerder: string) => {
  laatste.consulent = beheerder;
  return actorCalled(beheerder).attemptsTo(BekijkDeTeams());
});

Then(
  'ziet {string} {string} met {string} als teamleider en {string} als consulent, op naam',
  (beheerder: string, team: string, teamleider: string, consulent: string) =>
    actorCalled(beheerder).attemptsTo(
      Ensure.that(TeamsDieDeBeheerderZag(), contain(team)),
      Ensure.that(
        LedenZoalsDeBeheerderZeZag(team),
        equals(
          [
            { wie: teamleider, rol: 'teamleider' as Teamrol },
            { wie: consulent, rol: 'consulent' as Teamrol },
          ].sort((a, b) => a.wie.localeCompare(b.wie)),
        ),
      ),
    ),
);

Then('ziet {string} {string} niet', (beheerder: string, team: string) =>
  actorCalled(beheerder).attemptsTo(Ensure.that(TeamsDieDeBeheerderZag(), not(contain(team)))),
);

// --- Teams en lidmaatschappen ---

When('{string} een team {string} aanmaakt', (beheerder: string, team: string) => {
  laatste.consulent = beheerder;
  return actorCalled(beheerder).attemptsTo(MaakEenTeam(team));
});

Then('is {string} een team van gemeente {string}, nog zonder leden', (team: string, gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(TeamVolgensDeGemeente(gemeente, team), equals({ naam: team, leden: 0 })),
  ),
);

When('{string} probeert een team zonder naam aan te maken', async (beheerder: string) => {
  await probeer(beheerder, { medewerker: beheerder }, HANDELING.aanmaken);
  return actorCalled(beheerder).attemptsTo(ProbeerEenTeamZonderNaamAanTeMaken());
});

When(
  new RegExp(`^"([^"]+)" "([^"]+)" als ${ROL} toevoegt aan "([^"]+)"$`),
  async (beheerder: string, medewerker: string, rol: Teamrol, team: string) => {
    laatste.consulent = beheerder;
    await actorCalled(TESTBEHEER).attemptsTo(ZorgDatHijBekendIs(medewerker));
    return actorCalled(beheerder).attemptsTo(VoegLidToe(medewerker, team, rol));
  },
);

When(
  new RegExp(`^"([^"]+)" probeert "([^"]+)" als ${ROL} toe te voegen aan "([^"]+)"$`),
  async (wie: string, medewerker: string, rol: Teamrol, team: string) => {
    await actorCalled(TESTBEHEER).attemptsTo(ZorgDatHijBekendIs(medewerker));
    await probeer(wie, { team }, HANDELING.toevoegen);
    return actorCalled(wie).attemptsTo(ProbeerLidToeTeVoegen(medewerker, team, rol));
  },
);

When(
  new RegExp(`^"([^"]+)" het lidmaatschap van "([^"]+)" als ${ROL} in "([^"]+)" beëindigt$`),
  (beheerder: string, medewerker: string, rol: Teamrol, team: string) => {
    laatste.consulent = beheerder;
    return actorCalled(beheerder).attemptsTo(BeeindigLidmaatschap(medewerker, team, rol));
  },
);

When(
  new RegExp(`^"([^"]+)" probeert het lidmaatschap van "([^"]+)" als ${ROL} in "([^"]+)" te beëindigen$`),
  async (beheerder: string, medewerker: string, rol: Teamrol, team: string) => {
    await probeer(beheerder, { team }, HANDELING.beeindigen);
    // Een consulent met open werk noemt de weigering bij de consulent, de laatste teamleider bij het team (BH8).
    laatste.beheerobject = rol === 'consulent' ? medewerker : team;
    return actorCalled(beheerder).attemptsTo(ProbeerLidmaatschapTeBeeindigen(medewerker, team, rol));
  },
);

When('{string} probeert {string} te hernoemen tot {string}', async (wie: string, team: string, naam: string) => {
  await probeer(wie, { team }, HANDELING.hernoemen);
  return actorCalled(wie).attemptsTo(ProbeerTeHernoemen(team, naam));
});

When('{string} probeert nieuwe meldingen bij {string} te laten binnenkomen', async (wie: string, team: string) => {
  await probeer(wie, { team }, HANDELING.ontvangen);
  laatste.beheerdoel = DOEL_INRICHTING;
  laatste.beheerobject = team;
  return actorCalled(wie).attemptsTo(ProbeerNieuweMeldingenTeLatenBinnenkomen(team));
});

// "is ... consulent in", "is ... nog consulent in", "is ... geen consulent (meer) in", "is ... nog teamleider van".
Then(
  new RegExp(`^is "([^"]+)" (nog |geen )?${ROL} (?:meer )?(?:in|van) "([^"]+)"$`),
  (medewerker: string, nog: string | null, rol: Teamrol, team: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(IsLid(medewerker, team, rol), nog === 'geen ' ? isFalse() : isTrue()),
    ),
);

Then('heet {string} nog steeds {string}', (team: string, naam: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(NaamVanHetTeam(team), equals(naam))),
);

// --- Weigeringen met een reden (R-023, BH8) ---

Then('wordt dat geweigerd, omdat een team een naam van 1 tot 200 tekens heeft', () =>
  actorCalled(bekend(laatste.consulent, 'beheerder')).attemptsTo(
    Ensure.that(RedenVanDeWeigering(), equals('naam ongeldig')),
  ),
);

/** De weigering noemt de medewerker of het team van de laatste poging, zoals de specificatie het zegt. */
const zelfde = (genoemd: string): void => {
  if (genoemd !== laatste.beheerobject) {
    throw new Error(`De weigering noemt ${genoemd}, maar de poging ging over ${laatste.beheerobject ?? 'niets'}`);
  }
};

Then('wordt dat geweigerd, omdat {string} in dat team nog meldingen heeft die niet zijn afgerond', (wie: string) => {
  zelfde(wie);
  return actorCalled(bekend(laatste.consulent, 'beheerder')).attemptsTo(
    Ensure.that(RedenVanDeWeigering(), equals('nog werk in dit team')),
  );
});

Then('wordt dat geweigerd, omdat {string} dan geen teamleider meer heeft', (team: string) => {
  zelfde(team);
  return actorCalled(bekend(laatste.consulent, 'beheerder')).attemptsTo(
    Ensure.that(RedenVanDeWeigering(), equals('laatste teamleider')),
  );
});

Then('wordt dat geweigerd, omdat {string} geen teamleider heeft', (team: string) => {
  zelfde(team);
  return actorCalled(bekend(laatste.consulent, 'beheerder')).attemptsTo(
    Ensure.that(RedenVanDeWeigering(), equals('team zonder teamleider')),
  );
});

// --- Medewerkers ---

When('{string} een nieuwe medewerker toevoegt met de naam {string}', (beheerder: string, naam: string) => {
  laatste.consulent = beheerder;
  return actorCalled(beheerder).attemptsTo(VoegEenMedewerkerToe(naam));
});

When('{string} de naam van die medewerker wijzigt in {string}', (beheerder: string, naam: string) =>
  actorCalled(beheerder).attemptsTo(WijzigDeNaamVanDieMedewerker(naam)),
);

Then('heet die medewerker {string}', (naam: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(NaamVanDieMedewerker(), equals(naam))),
);

// --- De teamleider ziet het nieuwe lid op naam (ADR-0034) ---

Then(
  'ziet {string} bij haar/zijn teams {string} met de consulenten {string} en {string}, op naam',
  (teamleider: string, team: string, eerste: string, tweede: string) =>
    actorCalled(teamleider).attemptsTo(
      Ensure.that(ConsulentenVanEenEigenTeam(team), equals([eerste, tweede].sort((a, b) => a.localeCompare(b)))),
    ),
);

// --- De geschiedenis (BH5, BH6) ---

Then(
  'staat in de geschiedenis van {string} dat {string} het team heeft aangemaakt',
  (team: string, beheerder: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        GeschiedenisVanTeam(team),
        contain({ wat: 'team', soort: 'toevoegen', door: beheerder, wie: null, rol: null, naam: team }),
      ),
    ),
);

Then(
  new RegExp(`^staat in de geschiedenis van "([^"]+)" dat "([^"]+)" "([^"]+)" als ${ROL} heeft toegevoegd$`),
  (team: string, beheerder: string, medewerker: string, rol: Teamrol) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        GeschiedenisVanTeam(team),
        contain({ wat: 'lidmaatschap', soort: 'toevoegen', door: beheerder, wie: medewerker, rol, naam: null }),
      ),
    ),
);

Then(
  new RegExp(
    `^staat in de geschiedenis van "([^"]+)" dat "([^"]+)" er ${ROL} was tot "([^"]+)" het lidmaatschap beëindigde$`,
  ),
  (team: string, medewerker: string, rol: Teamrol, beheerder: string) =>
    actorCalled(TESTBEHEER).attemptsTo(Ensure.that(WasLidTotBeeindigd(team, medewerker, rol, beheerder), isTrue())),
);

Then(
  'staat in de geschiedenis van die medewerker dat {string} de naam heeft gewijzigd van {string} in {string}',
  (beheerder: string, van: string, naar: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NaamswijzigingenVanDieMedewerker(), contain({ door: beheerder, van, in: naar })),
    ),
);

// --- Wat de beheerder van de geschiedenis ziet (AUD-075) ---

When('{string} de laatste wijzigingen van {string} bekijkt', (beheerder: string, team: string) => {
  laatste.consulent = beheerder;
  return actorCalled(beheerder).attemptsTo(BekijkDeLaatsteWijzigingen(team));
});

Then(
  new RegExp(
    `^ziet "([^"]+)" als laatste wijziging dat "([^"]+)" het lidmaatschap van "([^"]+)" als ${ROL} heeft beëindigd$`,
  ),
  (kijker: string, door: string, lid: string, rol: Teamrol) =>
    actorCalled(kijker).attemptsTo(
      Ensure.that(LaatsteWijziging(), equals({ wat: 'lidmaatschap beëindigd' as const, lid, rol, door })),
    ),
);

Then('ziet {string} bij de laatste wijziging de naam van {string}', (kijker: string, door: string) =>
  actorCalled(kijker).attemptsTo(Ensure.that(NaamBijDeLaatsteWijziging(), equals(door))),
);

// --- De audittrail (R-005, BH6) ---

/** Welke handelingen de zin noemt, zoals de trigger (een wijziging) of de API (raadplegen) ze schrijft. */
const HANDELINGEN: Readonly<Record<string, readonly string[]>> = {
  geraadpleegd: ['raadplegen'],
  'de geschiedenis geraadpleegd': ['geschiedenis raadplegen'],
  toegevoegd: ['toevoegen'],
  verwijderd: ['verwijderen'],
  'toegevoegd en gewijzigd': ['toevoegen', 'wijzigen'],
};

Then(
  /^staat in de audittrail van gemeente "([^"]+)" dat "([^"]+)" (?:(de geschiedenis van )?team "([^"]+)"|een lid van team "([^"]+)"|die medewerker) heeft (geraadpleegd|toegevoegd en gewijzigd|toegevoegd|verwijderd), met doel "([^"]+)" en tijdstip$/,
  (
    gemeente: string,
    medewerker: string,
    geschiedenis: string | null,
    team: string | null,
    lidVan: string | null,
    wat: string,
    doel: string,
  ) => {
    const over: Beheerobject = team !== null ? { team } : lidVan !== null ? { lid: lidVan } : 'die medewerker';
    return actorCalled(TESTBEHEER).attemptsTo(
      ...(HANDELINGEN[geschiedenis === null ? wat : `de geschiedenis ${wat}`] ?? []).map((handeling) =>
        Ensure.that(AuditOverBeheer(gemeente, medewerker, over), contain({ handeling, doel })),
      ),
      Ensure.that(HeeftElkeBeheerregelEenTijdstip(gemeente, medewerker, over), isTrue()),
    );
  },
);

// --- Wie het niet mag ---

When('{string} probeert melding {string} in te zien', (wie: string, melding: string) => {
  laatste.consulent = wie;
  laatste.melding = melding;
  laatste.poging = 'inzien';
  return actorCalled(wie).attemptsTo(ProbeerMeldingTeBekijken(melding));
});

/** Wat een geweigerde beheerhandeling in de audittrail zet: `<handeling> geweigerd` met het doel (BE-R2). */
export const beheerGeweigerdInDeAudit = (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      NieuweAuditregelsVan(gemeente, bekend(laatste.consulent, 'beheerder')),
      contain({
        handeling: `${bekend(laatste.beheerhandeling, 'beheerhandeling')} geweigerd`,
        doel: laatste.beheerdoel ?? DOEL,
      }),
    ),
  );

/** Na een geweigerde beheerhandeling: niets van deze medewerker in de audittrail van de gemeente sinds de poging. */
export const nietsOverHetBeheer = (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(NieuweAuditregelsVan(gemeente, bekend(laatste.consulent, 'medewerker')), equals([])),
  );

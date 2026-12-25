import { randomUUID } from 'node:crypto';
import type { Locator, Page } from 'playwright';
import type { Beheerweigering, EigenTeam, Teamrol, TeamVoorDeBeheerder, UitkomstBeheer } from '../../../dsl/poorten.ts';
import { gebruikerId } from '../../api/aanmelden.ts';
import { gebruikersnaam, gemeenteVan, idVanTeam, legTeamIdVast, teamnaam, teamsVanHetScenario } from '../../context.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';

// Teams en medewerkers (R-023, ADR-0035; `/beheer`, BeheerScherm.tsx) en de eigen teams van de teamleider op Werk
// overdragen (`/team/overdragen`, ADR-0034). Zoeken op rol en toegankelijke naam (testen.md): een team is een regio met
// zijn naam, met de formulieren "Lid toevoegen aan …" en "Naam van … wijzigen". Een team van dit scenario heet met het
// achtervoegsel van het scenario (`teamnaam`), zodat de driver het vindt tussen de teams uit eerdere runs (LES-0011).
// Het ID dat het systeem een nieuw team geeft, staat niet op het scherm; de driver leest het uit het antwoord van de
// API, zoals bij het contactmoment. Een medewerker staat in de keuzelijst met naam en ID; de driver kiest op het ID.

const escape = (tekst: string): string => tekst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** De vaste zinnen van het scherm bij een weigering (`WOORDEN_BIJ_REDEN` en `foutBij` in BeheerScherm.tsx). */
const WEIGERINGEN: readonly (readonly [string, Beheerweigering])[] = [
  ['Vul een naam in van 1 tot 200 tekens.', 'naam ongeldig'],
  ['Deze medewerker heeft die rol al in dit team.', 'al lid'],
  ['Deze medewerker heeft die rol niet (meer) in dit team.', 'geen lid'],
  ['Er is al een medewerker met dit ID.', 'medewerker bestaat al'],
  ['Deze consulent heeft in dit team nog meldingen of aanvragen die niet zijn afgerond.', 'nog werk in dit team'],
  ['Dit is de laatste teamleider van het team.', 'laatste teamleider'],
  ['Dit team heeft geen teamleider,', 'team zonder teamleider'],
  ['Niet gevonden: het team of de medewerker bestaat niet (meer).', 'niet gevonden'],
  ['Alleen een beheerder kan teams en medewerkers beheren.', 'geen beheerder'],
];

const ROLWOORD: Readonly<Record<Teamrol, string>> = { consulent: 'consulent', teamleider: 'teamleider' };

/** Het scherm Teams en medewerkers, met de teams en medewerkers binnen. */
async function beheerscherm(ingelogd: IngelogdePagina): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer'));
  const fout = pagina.getByRole('alert').first();
  const klaar = pagina.getByRole('form', { name: 'Team aanmaken' });
  await klaar.or(fout).first().waitFor();
  if (!(await klaar.isVisible())) throw new Error(`Teams en medewerkers: ${await fout.innerText()}`);
  return pagina;
}

const teamregio = (pagina: Page, team: string): Locator =>
  pagina.getByRole('region', { name: teamnaam(team), exact: true });

/** Wacht op de bevestiging bovenaan of op de fout bij het formulier, en zegt wat het was. */
async function uitkomst(pagina: Page, bevestiging: string): Promise<UitkomstBeheer> {
  const gelukt = pagina.getByRole('status').getByText(bevestiging, { exact: true });
  const fout = pagina.getByRole('alert').first();
  await gelukt.or(fout).first().waitFor();
  if (await gelukt.isVisible()) return 'gelukt';
  const tekst = await fout.innerText();
  const weigering = WEIGERINGEN.find(([zin]) => tekst.includes(zin));
  if (weigering) return { geweigerd: weigering[1] };
  throw new Error(`Teams en medewerkers: ${tekst}`);
}

/** Kiest in een keuzelijst de medewerker met dit ID; de optie heet "<naam> (<ID>)". */
async function kiesMedewerker(keuzelijst: Locator, id: string): Promise<void> {
  const optie = (await keuzelijst.getByRole('option').allInnerTexts()).find((o) => o.trim().endsWith(`(${id})`));
  if (!optie) throw new Error(`De medewerker met ID ${id} staat niet in de keuzelijst`);
  await keuzelijst.selectOption({ label: optie.trim() });
}

const medewerkerId = (medewerker: string): Promise<string> =>
  gebruikerId(gemeenteVan(medewerker), gebruikersnaam(medewerker));

export const teamsVanDeGemeente = async (ingelogd: IngelogdePagina): Promise<readonly TeamVoorDeBeheerder[]> => {
  const pagina = await beheerscherm(ingelogd);
  const teams: TeamVoorDeBeheerder[] = [];
  for (const { team } of teamsVanHetScenario()) {
    const regio = teamregio(pagina, team);
    if ((await regio.count()) === 0) continue;
    const tabel = regio.getByRole('table', { name: `Leden van ${teamnaam(team)}` });
    const leden: { naam: string | null; rol: Teamrol }[] = [];
    if ((await tabel.count()) > 0) {
      for (const rij of await tabel.getByRole('row').all()) {
        const cellen = rij.getByRole('cell');
        if ((await cellen.count()) === 0) continue; // de kopregel
        const naam = (await cellen.nth(0).innerText()).trim();
        const rol = (await cellen.nth(2).innerText()).trim();
        if (rol !== 'consulent' && rol !== 'teamleider') throw new Error(`Een onbekende rol in ${team}: ${rol}`);
        leden.push({ naam: naam === '(geen naam)' ? null : naam, rol });
      }
    }
    teams.push({ team, leden });
  }
  return teams;
};

/** Een team aanmaken; de gemeente is die van de beheerder, voor het ID dat de driver vastlegt. */
export const maakTeam = async (ingelogd: IngelogdePagina, team: string, gemeente: string): Promise<UitkomstBeheer> => {
  const pagina = await beheerscherm(ingelogd);
  const naam = team === '' ? '' : teamnaam(team);
  const formulier = pagina.getByRole('form', { name: 'Team aanmaken' });
  await formulier.getByRole('textbox', { name: 'Naam van het nieuwe team' }).fill(naam);
  // Het ID staat niet op het scherm (BH1). Na het aanmaken haalt het scherm de teams opnieuw op; het ID staat in die
  // lijst, bij de naam. Het antwoord op het aanmaken zelf leest het scherm niet (alleen de status), en dan rondt
  // Chromium de body niet af: daarop wachten blijft hangen.
  const lijst = pagina
    .waitForResponse((r) => new URL(r.url()).pathname === '/api/beheer/teams' && r.request().method() === 'GET')
    .then(async (r) => ((await r.json()) as { teams: { id: string; naam: string }[] }).teams);
  lijst.catch(() => undefined); // na een weigering komt er geen nieuwe lijst
  await formulier.getByRole('button', { name: 'Team aanmaken' }).click();
  const gevolg = await uitkomst(pagina, `${naam} is aangemaakt, nog zonder leden.`);
  if (gevolg === 'gelukt') {
    const gevonden = (await lijst).filter((t) => t.naam === naam);
    if (gevonden.length !== 1 || !gevonden[0]) throw new Error(`${naam} staat niet precies één keer in de lijst`);
    legTeamIdVast(team, gevonden[0].id, gemeente);
  }
  return gevolg;
};

/** Een team van een andere gemeente staat niet op het scherm (R-023, ADR-0003): alleen via de API (tests/scenarios.ts). */
export const hernoemTeam: Handeling<'hernoemTeam'> = async () => {
  throw new Error('Het scherm biedt een team van een andere gemeente niet aan; dit scenario loopt alleen via de API');
};

export const laatNieuweMeldingenBinnenkomen: Handeling<'laatNieuweMeldingenBinnenkomen'> = async (ingelogd, team) => {
  const pagina = await beheerscherm(ingelogd);
  const naam = teamnaam(team);
  const regio = teamregio(pagina, team);
  await regio.getByRole('button', { name: `Laat nieuwe meldingen bij ${naam} binnenkomen`, exact: true }).click();
  await regio.getByRole('button', { name: 'Ja, wijzigen' }).click();
  return uitkomst(pagina, `Nieuwe meldingen komen vanaf nu bij ${naam} binnen.`);
};

export const voegLidToe: Handeling<'voegLidToe'> = async (ingelogd, team, medewerker, rol) => {
  const pagina = await beheerscherm(ingelogd);
  const regio = teamregio(pagina, team);
  if ((await regio.count()) !== 1) throw new Error(`${team} staat niet precies één keer op het scherm`);
  const formulier = regio.getByRole('form', { name: `Lid toevoegen aan ${teamnaam(team)}` });
  await kiesMedewerker(formulier.getByRole('combobox', { name: 'Medewerker' }), await medewerkerId(medewerker));
  await formulier.getByRole('combobox', { name: 'Rol in het team' }).selectOption(rol);
  await formulier.getByRole('button', { name: 'Lid toevoegen' }).click();
  // De bevestiging noemt de naam uit `medewerker`; die kent de driver niet zeker, dus alleen het einde van de zin.
  return uitkomstMetEinde(pagina, ` is ${ROLWOORD[rol]} in ${teamnaam(team)}.`);
};

export const beeindigLidmaatschap: Handeling<'beeindigLidmaatschap'> = async (ingelogd, team, medewerker, rol) => {
  const pagina = await beheerscherm(ingelogd);
  const id = await medewerkerId(medewerker);
  const knop = teamregio(pagina, team).getByRole('button', {
    name: new RegExp(`^Lidmaatschap beëindigen van .* \\(${escape(id)}\\) als ${rol} in ${escape(teamnaam(team))}$`),
  });
  if ((await knop.count()) !== 1) throw new Error(`Het scherm biedt het lidmaatschap van ${medewerker} niet aan`);
  await knop.click();
  await teamregio(pagina, team).getByRole('button', { name: 'Ja, beëindigen' }).click();
  return uitkomstMetEinde(pagina, ` is geen ${ROLWOORD[rol]} meer in ${teamnaam(team)}.`);
};

export const voegMedewerkerToe: Handeling<'voegMedewerkerToe'> = async (ingelogd, naam) => {
  const pagina = await beheerscherm(ingelogd);
  // Een vers ID in de vorm van een account-ID, dat bij geen account in de realm hoort (beheer.feature).
  const id = randomUUID();
  const formulier = pagina.getByRole('form', { name: 'Medewerker toevoegen' });
  await formulier.getByRole('textbox', { name: 'ID van het account' }).fill(id);
  await formulier.getByRole('textbox', { name: 'Naam' }).fill(naam);
  await formulier.getByRole('button', { name: 'Medewerker toevoegen' }).click();
  const gevolg = await uitkomst(pagina, `${naam.trim()} is toegevoegd met het ID ${id}.`);
  return gevolg === 'gelukt' ? { medewerker: id } : gevolg;
};

export const wijzigNaamVanMedewerker: Handeling<'wijzigNaamVanMedewerker'> = async (ingelogd, medewerker, naam) => {
  const pagina = await beheerscherm(ingelogd);
  const formulier = pagina.getByRole('form', { name: 'Naam van een medewerker wijzigen' });
  await kiesMedewerker(formulier.getByRole('combobox', { name: 'Medewerker' }), medewerker);
  await formulier.getByRole('textbox', { name: 'Nieuwe naam' }).fill(naam);
  await formulier.getByRole('button', { name: 'Naam wijzigen' }).click();
  return uitkomstMetEinde(pagina, ` heet nu ${naam.trim()}.`);
};

/** Als `uitkomst`, voor een bevestiging die begint met een naam die de driver niet zeker kent. */
async function uitkomstMetEinde(pagina: Page, einde: string): Promise<UitkomstBeheer> {
  const gelukt = pagina.getByRole('status').getByText(new RegExp(`${escape(einde)}$`));
  const fout = pagina.getByRole('alert').first();
  await gelukt.or(fout).first().waitFor();
  if (await gelukt.isVisible()) return 'gelukt';
  return uitkomst(pagina, einde);
}

/**
 * De eigen teams van de teamleider, op Werk overdragen: met één team "Het werk gaat over binnen …", met meer de
 * keuzelijst Team. Per team van dit scenario de consulenten uit de keuzelijst "Van consulent", op naam (ADR-0034).
 */
export const mijnTeams = async (ingelogd: IngelogdePagina, teamleider: string): Promise<readonly EigenTeam[]> => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/team/overdragen'));
  const formulier = pagina.getByRole('form', { name: 'Werk overdragen' });
  const geen = pagina.getByText('Je bent van geen team teamleider.', { exact: false });
  const fout = pagina.getByRole('alert').first();
  await formulier.or(geen).or(fout).first().waitFor();
  if (await fout.isVisible()) throw new Error(`Werk overdragen: ${await fout.innerText()}`);
  if (!(await formulier.isVisible())) return [];

  const teamkeuze = formulier.getByRole('combobox', { name: 'Team' });
  const meer = (await teamkeuze.count()) > 0;
  const teams: EigenTeam[] = [];
  for (const { team, gemeente } of teamsVanHetScenario()) {
    if (gemeente !== gemeenteVan(teamleider)) continue;
    const naam = teamnaam(team);
    if (meer) {
      const opties = await teamkeuze.getByRole('option').allInnerTexts();
      if (!opties.some((o) => o.trim() === naam)) continue;
      await teamkeuze.selectOption(idVanTeam(team));
    } else if (!(await formulier.getByText(`Het werk gaat over binnen ${naam}.`, { exact: true }).isVisible())) {
      continue;
    }
    const consulenten = (await formulier.getByRole('combobox', { name: 'Van consulent' }).getByRole('option').all())
      .slice(1) // "Kies een consulent"
      .map((o) => o.innerText());
    teams.push({
      team,
      consulenten: (await Promise.all(consulenten)).map((c) => (c.trim() === 'Naam onbekend' ? null : c.trim())),
    });
  }
  return teams;
};

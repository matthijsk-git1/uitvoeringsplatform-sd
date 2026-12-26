import type { Locator, Page } from 'playwright';
import type { Taak, UitkomstInzien, UitkomstOppakken, ZaakVoorDeConsulent } from '../../../dsl/poorten.ts';
import { kalenderdatum } from '../datum.ts';
import { correctieverzoekAnker } from '../../../../apps/werkplek/src/anker.ts';
import { apiId, uniekId } from '../../context.ts';
import { type IngelogdePagina, nummerOpHetScherm, werkplek } from './browser.ts';

// Het scherm van één melding (`/meldingen/:id`): bekijken, oppakken, de status en de taken.

export async function bekijkMelding(ingelogd: IngelogdePagina, melding: string): Promise<UitkomstInzien> {
  // Een melding uit de specificatie ("M-1") of uit het portaal (bij haar ID van de API), zoals in de API-driver.
  const pagina = await openMelding(ingelogd, melding, apiId(melding));
  return (await pagina.getByRole('alert').isVisible()) ? 'geweigerd' : 'getoond';
}

/**
 * De zaak (W2) zoals de consulent haar voorbereidt (R-011, R-013): de kaart Hulpvraag, en onder Termijnen "Einde
 * onderzoek" en "Onderzoek uitgevoerd" (`onderzoek` in apps/werkplek/src/opmaak.ts). `tekst` is de hele hoofdinhoud.
 */
export async function zaak(
  ingelogd: IngelogdePagina,
  melding: string,
  peildatum: string | undefined,
): Promise<ZaakVoorDeConsulent | 'geweigerd'> {
  const id = apiId(melding);
  const pagina = await openMelding(ingelogd, melding, id, peildatum);
  if (await pagina.getByRole('alert').first().isVisible()) return 'geweigerd';
  const hulpvraag = pagina.getByRole('region', { name: 'Hulpvraag' }).getByRole('paragraph');
  const hulpvraagtekst = (await hulpvraag.innerText()).trim();
  const termijnen = pagina.getByRole('region', { name: 'Termijnen' });
  // Bij een afgeronde melding staan de historische einddatums achter de uitklapknop.
  const uitleg = termijnen.getByText('Uitleg over de termijn', { exact: true });
  if (await uitleg.isVisible()) await uitleg.click();
  const waarde = async (begrip: string) =>
    (
      await termijnen
        .getByRole('term')
        .filter({ hasText: new RegExp(`^${begrip}$`) })
        .locator('xpath=following-sibling::dd[1]')
        .innerText()
    ).trim();
  const einde = await waarde('Einde onderzoek');
  const uitgevoerd = await waarde('Onderzoek uitgevoerd');
  const op = /^Uitgevoerd op (\d{1,2} \p{L}+ \d{4})/u.exec(uitgevoerd);
  return {
    cliënt: await cliëntOpDeZaak(pagina),
    hulpvraag: hulpvraagtekst === 'Geen hulpvraag vastgelegd.' ? null : hulpvraagtekst,
    einddatum: einde === 'onbekend' ? null : kalenderdatum(einde),
    onderzoek: {
      dag: op?.[1] ? kalenderdatum(op[1]) : null,
      binnenTermijn: uitgevoerd.includes('binnen de termijn')
        ? 'ja'
        : uitgevoerd.includes('na het einde van de termijn')
          ? 'nee'
          : null,
    },
    tekst: await pagina.getByRole('main').innerText(),
    bewaring: await bewaringOpDeZaak(pagina),
  };
}

/** De regel "Cliënt: Kees de Hoop, geboren op 19 april 1967" onder de kop (R-052; `Clientregel.tsx`). */
async function cliëntOpDeZaak(pagina: Page): Promise<ZaakVoorDeConsulent['cliënt']> {
  const regel = await pagina.getByText(/^Cliënt: /).innerText();
  const [, naam = '', geboren] = /^Cliënt: (.+), (?:geboren op (.+)|geboortedatum onbekend)$/u.exec(regel.trim()) ?? [];
  if (naam === '') throw new Error(`Onbekende regel over de cliënt: ${regel}`);
  return {
    naam: naam === 'naam onbekend' ? null : naam,
    geboortedatum: geboren === undefined ? null : kalenderdatum(geboren),
  };
}

/**
 * De kaart "Bewaren en vernietigen" (R-034): de vier waarden uit de gegevenslijst, of null als de kaart zegt dat de
 * zaak geen categorie heeft. De categorie staat er als nummer met omschrijving; de DSL kent alleen het nummer.
 */
async function bewaringOpDeZaak(pagina: Page): Promise<ZaakVoorDeConsulent['bewaring']> {
  const kaart = pagina.getByRole('region', { name: 'Bewaren en vernietigen' });
  const geen = kaart.getByText(/^Geen categorie:/);
  const lijst = kaart.getByRole('term').first();
  await geen.or(lijst).first().waitFor();
  if (await geen.isVisible()) return null;
  const waarde = async (begrip: string) =>
    (
      await kaart
        .getByRole('term')
        .filter({ hasText: new RegExp(`^${begrip}$`) })
        .locator('xpath=following-sibling::dd[1]')
        .innerText()
    ).trim();
  return {
    categorie: (await waarde('Categorie')).split(' ')[0] ?? '',
    grondslag: await waarde('Grondslag'),
    laatsteWijziging: kalenderdatum(await waarde('Laatste wijziging')),
    vroegsteDagVanVernietigen: kalenderdatum(await waarde('Vroegste dag van vernietigen')),
  };
}

export async function pakOp(ingelogd: IngelogdePagina, melding: string): Promise<UitkomstOppakken> {
  const pagina = await openMelding(ingelogd, melding);
  const knop = pagina.getByRole('button', {
    name: `Oppakken melding ${await nummerOpHetScherm(pagina, uniekId(melding))}`,
  });
  if (!(await knop.isVisible())) return 'geweigerd';
  await knop.click();
  const status = pagina.getByRole('status');
  await status.filter({ hasText: /\S/ }).waitFor();
  return (await status.innerText()).includes('is opgepakt') ? 'opgepakt' : 'geweigerd';
}

export async function statusVan(ingelogd: IngelogdePagina, melding: string): Promise<string> {
  const pagina = await openMelding(ingelogd, melding);
  // De waarde naast het begrip "Status" in de gegevenslijst van de melding.
  const status = pagina
    .getByRole('term')
    .filter({ hasText: /^Status$/ })
    .locator('xpath=following-sibling::dd[1]');
  return (await status.innerText()).trim();
}

/** De soort van een taak zoals de zaak hem noemt, met een kleine letter: dat is de waarde van de API (ADR-0029). */
const SOORTEN: ReadonlySet<string> = new Set([
  'overdracht',
  'correctieverzoek',
  'besluit opnieuw aanbieden',
  'besluit versturen',
]);

/** Het correctieverzoek waar de link van een taak heen gaat; het anker is dat van `anker.ts` van de werkplek. */
async function correctieverzoekVan(punt: Locator): Promise<string | null> {
  const link = punt.getByRole('link');
  const href = (await link.count()) === 1 ? await link.getAttribute('href') : null;
  const fragment = decodeURIComponent(href?.split('#')[1] ?? '');
  const voorvoegsel = correctieverzoekAnker('');
  return fragment.startsWith(voorvoegsel) ? fragment.slice(voorvoegsel.length) : null;
}

function soortVan(naam: string): string {
  const soort = naam.toLowerCase();
  if (!SOORTEN.has(soort)) throw new Error(`Een onbekende soort taak op de zaak: ${naam}`);
  return soort;
}

/**
 * De taken bij de melding (V4): de open taken in het blok "Eerst nodig" en de afgehandelde in de kaart Taken. Het blok zegt alleen
 * van wie een taak is als ze niet van jou is; de zaak vergelijkt daarvoor de eigenaar met het ID uit `/api/ik` en toont het ID zelf
 * niet. Het ID van een correctieverzoek staat in de link van de taak naar het verzoek op het verslag. Een melding uit de specificatie
 * ("M-1") of een melding uit het portaal (bij haar ID van de API), zoals in de API-driver.
 */
export async function takenBij(ingelogd: IngelogdePagina, melding: string): Promise<readonly Taak[]> {
  const pagina = await openMelding(ingelogd, melding, apiId(melding));
  if (await pagina.getByRole('alert').first().isVisible()) {
    throw new Error(`De zaak is niet te openen: ${await pagina.getByRole('alert').first().innerText()}`);
  }
  // De zaak staat er in haar geheel, maar van wie de taken zijn is een tweede verzoek.
  await pagina.getByRole('region', { name: 'Termijnen' }).waitFor();
  await pagina.getByText('Bezig met laden…').waitFor({ state: 'detached' });

  const taken: Taak[] = [];
  for (const punt of await pagina.getByRole('region', { name: 'Eerst nodig' }).getByRole('listitem').all()) {
    const tekst = await punt.innerText();
    if (tekst.includes('is nu niet bekend')) {
      throw new Error('De zaak weet niet van wie de taak is: /api/ik lukte niet');
    }
    // "Aandacht: overdracht." of "Houdt de bekendmaking tegen: besluit versturen."
    const naam = /^[^:]+: (.+)\.$/.exec((await punt.locator('strong').innerText()).trim())?.[1] ?? '';
    taken.push({
      soort: soortVan(naam),
      correctieverzoek: await correctieverzoekVan(punt),
      status: 'open',
      vanMij: !/Deze taak is van (een collega|niemand)\./.test(tekst),
    });
  }

  // Een taak kan intussen afgehandeld zijn. Lees die via dezelfde bediening als de consulent.
  const kaart = pagina.getByRole('region', { name: 'Taken' });
  const eerder = kaart.locator('summary').filter({ hasText: /^Afgehandelde taken / });
  if (!(await eerder.isVisible())) return taken;
  await eerder.click();
  for (const rij of await kaart.getByRole('table').getByRole('row').all()) {
    const cellen = rij.getByRole('cell');
    if ((await cellen.count()) === 0) continue; // de rij met de kolomkoppen
    const [taak, status, van] = (await cellen.allInnerTexts()).map((t) => t.trim());
    if (status !== 'afgehandeld') throw new Error(`Een onbekende status van een taak: ${status}`);
    if (van === 'onbekend') throw new Error('De zaak weet niet van wie de taak is: /api/ik lukte niet');
    taken.push({
      soort: soortVan(taak ?? ''),
      correctieverzoek: await correctieverzoekVan(rij),
      status,
      vanMij: van === 'van jou',
    });
  }
  return taken;
}

/** Opent /meldingen/:id en wacht tot de melding of de weigering er staat. */
export async function openMelding(
  ingelogd: IngelogdePagina,
  melding: string,
  id: string = uniekId(melding),
  peildatum?: string,
): Promise<Page> {
  const pagina = await ingelogd();
  const pad = `/meldingen/${encodeURIComponent(id)}`;
  await pagina.goto(werkplek(peildatum ? `${pad}?peildatum=${peildatum}` : pad));
  await pagina
    .getByRole('term')
    .filter({ hasText: /^Status$/ })
    .or(pagina.getByRole('alert'))
    .first()
    .waitFor();
  return pagina;
}

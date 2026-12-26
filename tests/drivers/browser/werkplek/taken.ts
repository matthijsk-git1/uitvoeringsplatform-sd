import type { Locator, Page } from 'playwright';
import type { Overeenkomst, RetourtaakInMijnTaken } from '../../../dsl/poorten.ts';
import { apiId } from '../../context.ts';
import { type Handeling, type IngelogdePagina, nummerOpHetScherm, werkplek } from './browser.ts';

// Mijn taken van de consulent (W7; ADR-0029, aanvulling 2026-12-05), op `/taken`: per open taak een regel, en bij een
// overdracht de knop "Overdracht van melding … van … afhandelen". De API raadpleegt alleen de meldingen die de lijst
// toont.

/** Opent Mijn taken; `tabel` is null als er geen open taken zijn. */
async function openMijnTaken(ingelogd: IngelogdePagina): Promise<{ pagina: Page; tabel: Locator | null }> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/taken'));
  const tabel = pagina.getByRole('table', { name: /^Mijn taken/ });
  const geen = pagina.getByText('Er zijn geen open taken bij de meldingen die aan jou zijn toegewezen.');
  const fout = pagina.getByRole('alert').first();
  await tabel.or(geen).or(fout).first().waitFor();
  if (await fout.isVisible()) throw new Error(`Mijn taken: ${await fout.innerText()}`);
  return { pagina, tabel: (await geen.isVisible()) ? null : tabel };
}

export const openOverdrachtenInMijnTaken: Handeling<'openOverdrachtenInMijnTaken'> = async (ingelogd, melding) => {
  const { pagina, tabel } = await openMijnTaken(ingelogd);
  if (tabel === null) return 0;
  const nummer = await nummerOpHetScherm(pagina, apiId(melding));
  return tabel
    .getByRole('button', { name: new RegExp(`^Overdracht van melding ${nummer} van .* afhandelen$`) })
    .count();
};

const VORIGE = /De vorige consulent was (.+?)\.(?:\s|$)/;

/** Van wie de melding kwam, per regel "Overdracht" bij de melding (R-010, AUD-067). */
export const vorigeConsulentenInMijnTaken: Handeling<'vorigeConsulentenInMijnTaken'> = async (ingelogd, melding) => {
  if ((await openOverdrachtenInMijnTaken(ingelogd, melding)) === 0) return [];
  const pagina = await ingelogd();
  const nummer = await nummerOpHetScherm(pagina, apiId(melding));
  const regels = await pagina
    .getByRole('table', { name: /^Mijn taken/ })
    .getByRole('row')
    .filter({ has: pagina.getByRole('link', { name: nummer, exact: true }) })
    .filter({ hasText: 'Overdracht' })
    .allInnerTexts();
  return regels.map((tekst) => VORIGE.exec(tekst)?.[1] ?? null);
};

// De taak `retourbericht` (R-032, R-033 van wmo-aanvraag): een regel met de aanleiding in gewone taal, en de knop
// "Toewijzing van melding … opnieuw versturen naar de aanbieder".

const AFGEKEURD = /De aanbieder keurde de toewijzing af(?: \(retourcode ([^)]+)\))?\./;
const UITGEBLEVEN = /De aanbieder reageerde niet binnen drie werkdagen op de toewijzing\./;
const NIET_VERZONDEN = /De toewijzing is na drie werkdagen nog niet bij de aanbieder aangekomen/;

export const retourtakenInMijnTaken: Handeling<'retourtakenInMijnTaken'> = async (ingelogd, melding) => {
  const { pagina, tabel } = await openMijnTaken(ingelogd);
  if (tabel === null) return [];
  const nummer = await nummerOpHetScherm(pagina, apiId(melding));
  const rijen = tabel
    .getByRole('row')
    .filter({ has: pagina.getByRole('link', { name: nummer, exact: true }) })
    .filter({ hasText: 'Retourbericht' });
  const taken: RetourtaakInMijnTaken[] = [];
  for (const tekst of await rijen.allInnerTexts()) {
    const afgekeurd = AFGEKEURD.exec(tekst);
    if (afgekeurd) {
      taken.push({ aanleiding: 'afgekeurd', retourcodes: afgekeurd[1]?.split(', ') ?? [], tekst });
    } else if (UITGEBLEVEN.test(tekst)) {
      taken.push({ aanleiding: 'uitgebleven', retourcodes: [], tekst });
    } else if (NIET_VERZONDEN.test(tekst)) {
      taken.push({ aanleiding: 'niet verzonden', retourcodes: [], tekst });
    } else {
      throw new Error('Mijn taken: een taak retourbericht zonder bekende aanleiding');
    }
  }
  return taken;
};

export const verstuurToewijzingOpnieuw: Handeling<'verstuurToewijzingOpnieuw'> = async (ingelogd, melding) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/taken'));
  const nummer = await nummerOpHetScherm(pagina, apiId(melding));
  const knop = pagina.getByRole('button', {
    name: `Toewijzing van melding ${nummer} opnieuw versturen naar de aanbieder`,
    exact: true,
  });
  await knop.waitFor();
  await knop.click();
  // De uitkomst staat in het statusgebied, ook als het niet lukte; ze noemt de melding.
  const uitkomst = pagina
    .getByRole('status')
    .filter({ hasText: `melding ${nummer}` })
    .first();
  await uitkomst.waitFor();
  const tekst = (await uitkomst.innerText()).trim();
  if (
    tekst !== `De toewijzing van melding ${nummer} wordt opnieuw naar de aanbieder verstuurd. De taak is afgehandeld.`
  )
    throw new Error(`Opnieuw versturen: ${tekst}`);
  return 'opnieuw verstuurd';
};

// De taak `mogelijke dubbele persoon` (R-006, AUD-076): "Beoordelen" opent een blok onder de regel. Pas dan haalt het scherm de vergelijking op.

const beoordelen = (nummer: string) => ({ name: `Mogelijke dubbele persoon bij melding ${nummer} beoordelen` });

export const mogelijkeDubbelen: Handeling<'mogelijkeDubbelen'> = async (ingelogd, melding) => {
  const { pagina, tabel } = await openMijnTaken(ingelogd);
  if (tabel === null) return 0;
  return tabel.getByRole('button', beoordelen(await nummerOpHetScherm(pagina, apiId(melding)))).count();
};

const OVEREENKOMST: Readonly<Record<string, Overeenkomst>> = {
  gelijk: 'gelijk',
  verschilt: 'verschilt',
  'niet te vergelijken': 'onbekend',
};

export const legGeenDubbeleVast: Handeling<'legGeenDubbeleVast'> = async (ingelogd, melding, reden) => {
  const { pagina } = await openMijnTaken(ingelogd);
  const nummer = await nummerOpHetScherm(pagina, apiId(melding));
  await pagina.getByRole('button', beoordelen(nummer)).click();
  const blok = pagina.locator('form').filter({ hasText: `Mogelijke dubbele persoon bij melding ${nummer}` });
  const lees = async (gegeven: string): Promise<Overeenkomst> => {
    const regel = await blok
      .getByRole('listitem')
      .filter({ hasText: `${gegeven}:` })
      .innerText();
    const gevonden = OVEREENKOMST[regel.slice(gegeven.length + 1).trim()];
    if (gevonden === undefined) throw new Error(`De vergelijking toont iets onverwachts: ${regel}`);
    return gevonden;
  };
  const gezien = {
    voornamen: await lees('Voornamen'),
    postcode: await lees('Postcode'),
    huisnummer: await lees('Huisnummer'),
  };
  await blok
    .getByRole('radio', { name: new RegExp(reden === 'gegevens verschillen' ? '^De gegevens' : '^De identiteit') })
    .check();
  await blok.getByRole('button', { name: 'Het is iemand anders' }).click();
  await pagina
    .getByRole('status')
    .getByText(`Vastgelegd: de persoon bij melding ${nummer} is iemand anders.`)
    .waitFor();
  return gezien;
};

import {
  BehandelBijstandViaDeBrowser,
  VraagBijstandInHetPortaalViaDeBrowser,
} from '../drivers/browser/inkomen-via-de-browser.ts';
import { legVast } from '../drivers/context.ts';
import { BeheerInkomenstestgegevensViaDeDatabase } from '../drivers/database/inkomenstestgegevens.ts';

// Een aanvraag voor bijzondere bijstand waarover een besluit kan komen (R-068 van inkomen), voor de toegankelijkheidscheck van de werkplek en van het
// portaal. Via de browser, zoals de scenario's: een besluit rust op te veel gegevens om het in de database na te bouwen, en in het cluster is de API van
// buiten niet bereikbaar en is er geen testclient (dreigingsmodel M2; scripts/ci/test-axe-formaten.mjs bewaakt dat). Het besluit is een afwijzing om de
// kosten: die vraagt geen berekening. Een toekenning loopt in bijzondere-bijstand-toekennen.feature. Alles is synthetisch, met een motivering en een toelichting die dat zeggen.

const GEMEENTE = 'Vlietdorp';
export const TOELICHTING = 'Synthetisch: er is geen besluit van de Raad met een eigen bijdrage.';
export const MOTIVERING = 'Synthetische motivering: de Raad voor Rechtsbijstand legde u geen eigen bijdrage op.';

// Eén keer inloggen per persoon, bij het eerste gebruik.
const kees = new VraagBijstandInHetPortaalViaDeBrowser('Kees');
const imke = new BehandelBijstandViaDeBrowser('Imke');
const ivo = new BehandelBijstandViaDeBrowser('Ivo');
const ines = new BehandelBijstandViaDeBrowser('Ines');

/** Kees vroeg aan, Imke wees toe en Ivo pakte op. Geeft het nummer van de aanvraag. */
export async function zetAanvraagInBehandeling(berichtenViaHetPortaal: boolean): Promise<string> {
  for (const naam of ['Kees', 'Imke', 'Ivo', 'Ines']) legVast(naam, GEMEENTE);
  const beheer = new BeheerInkomenstestgegevensViaDeDatabase();
  await beheer.laatAanvragenToe(GEMEENTE);
  await beheer.maakLid(GEMEENTE, { Imke: 'inkomensteamleider', Ivo: 'inkomensconsulent' });
  const { aanvraag } = await kees.vraagAan({ metPartner: false, berichtenViaHetPortaal });
  await imke.geefAan(aanvraag, 'Ivo');
  await ivo.pakOp(aanvraag);
  return aanvraag;
}

/** Een aanvraag met een afwijzing die in het portaal is bekendgemaakt. */
export async function zetAfwijzingBekendgemaakt(): Promise<string> {
  const aanvraag = await zetAanvraagInBehandeling(true);
  await ivo.biedAfwijzingAan(aanvraag, TOELICHTING, MOTIVERING);
  await ines.stelBesluitVast(aanvraag);
  return aanvraag;
}

import { BehandelBijstandViaDeApi, VraagBijstandInHetPortaalViaDeApi } from '../drivers/api/inkomen-via-de-api.ts';
import { legVast } from '../drivers/context.ts';
import { BeheerInkomenstestgegevensViaDeDatabase } from '../drivers/database/inkomenstestgegevens.ts';

// Een aanvraag voor bijzondere bijstand waarover een besluit kan komen (R-068 van inkomen), voor de toegankelijkheidscheck van de werkplek en van het
// portaal. Via de API, zoals de scenario's: een besluit rust op te veel gegevens om het in de database na te bouwen. Het besluit is een afwijzing om de
// kosten, want rekenen kan pas vanaf 2027 (zie bijzondere-bijstand-besluiten.feature). Alles is synthetisch, met een motivering en een toelichting die dat zeggen.

const GEMEENTE = 'Vlietdorp';
export const TOELICHTING = 'Synthetisch: er is geen besluit van de Raad met een eigen bijdrage.';
export const MOTIVERING = 'Synthetische motivering: de Raad voor Rechtsbijstand legde u geen eigen bijdrage op.';

/** Kees vroeg aan, Imke wees toe en Ivo pakte op. Geeft het nummer van de aanvraag. */
export async function zetAanvraagInBehandeling(berichtenViaHetPortaal: boolean): Promise<string> {
  for (const naam of ['Kees', 'Imke', 'Ivo', 'Ines']) legVast(naam, GEMEENTE);
  const beheer = new BeheerInkomenstestgegevensViaDeDatabase();
  await beheer.laatAanvragenToe(GEMEENTE);
  await beheer.maakLid(GEMEENTE, { Imke: 'inkomensteamleider', Ivo: 'inkomensconsulent' });
  const { aanvraag } = await new VraagBijstandInHetPortaalViaDeApi('Kees').vraagAan({
    metPartner: false,
    berichtenViaHetPortaal,
  });
  await new BehandelBijstandViaDeApi('Imke').geefAan(aanvraag, 'Ivo');
  await new BehandelBijstandViaDeApi('Ivo').pakOp(aanvraag);
  return aanvraag;
}

/** Een aanvraag met een afwijzing die in het portaal is bekendgemaakt. */
export async function zetAfwijzingBekendgemaakt(): Promise<string> {
  const aanvraag = await zetAanvraagInBehandeling(true);
  await new BehandelBijstandViaDeApi('Ivo').biedAfwijzingAan(aanvraag, TOELICHTING, MOTIVERING);
  await new BehandelBijstandViaDeApi('Ines').stelBesluitVast(aanvraag);
  return aanvraag;
}

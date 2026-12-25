import { Interaction } from '@serenity-js/core';
import { BeheerTestgegevens, WerkMetHetPlatform } from './poorten.ts';

// Taken voor toewijzen en verdelen (R-009, R-010; C-R02, ADR-0027), in domeintaal (screenplay): de stand in het team
// dat de meldingen uit het portaal krijgt, als testgegevens, en het toewijzen door de teamleider. Geen HTTP- of
// browserdetails (.claude/rules/testen.md).

export const MaakDeOpenstaandeMeldingen = (eerste: string, tweede: string, stand: 'evenveel' | 'minder') =>
  Interaction.where(`#actor geeft ${eerste} ${stand} openstaande meldingen dan ${tweede}`, (actor) =>
    BeheerTestgegevens.as(actor).openstaandInHetPortaalteam(eerste, tweede, stand),
  );

export const GeefEenLatereToewijzing = (eerste: string, tweede: string) =>
  Interaction.where(`#actor geeft ${eerste} een toewijzing later dan die van ${tweede}`, (actor) =>
    BeheerTestgegevens.as(actor).laatsteToewijzingLaterDan(eerste, tweede),
  );

export const MaakVandaagAfwezig = (medewerker: string) =>
  Interaction.where(`#actor legt vast dat ${medewerker} vandaag afwezig is`, (actor) =>
    BeheerTestgegevens.as(actor).isVandaagAfwezig(medewerker),
  );

export const MaakDatNooitIsIngelogd = (medewerker: string) =>
  Interaction.where(`#actor legt vast dat met het account van ${medewerker} nog nooit is ingelogd`, (actor) =>
    BeheerTestgegevens.as(actor).logdeNooitIn(medewerker),
  );

/** In de gemeente van de verdeelregel uit het scenario. */
export const MaakAlleConsulentenAfwezig = () =>
  Interaction.where(`#actor legt vast dat alle consulenten van het portaalteam afwezig zijn`, (actor) =>
    BeheerTestgegevens.as(actor).alleConsulentenVanHetPortaalteamAfwezig(),
  );

/**
 * De teamleider wijst een melding zonder consulent toe (R-010). De API kent geen eigen handeling: het is herverdelen
 * van een melding zonder toewijzing (melding-herverdelen.ts), met een reden uit de vaste lijst.
 */
export const WijsToe = (melding: string, naar: string, reden: string, toelichting: string) =>
  Interaction.where(`#actor wijst ${melding} toe aan ${naar} met reden ${reden}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).herverdeel(melding, naar, reden, toelichting);
    if (uitkomst !== 'herverdeeld') throw new Error(`${melding} kon niet worden toegewezen`);
  });

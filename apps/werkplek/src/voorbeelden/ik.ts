import { type Ik, ikSchema } from '../bff/ik';

// Voorbeelden van wie er is ingelogd, zoals de BFF ze geeft (`GET /auth/ik`). Alleen synthetisch. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`.
// Elke andere export hier is een voorbeeld.

export const schema = ikSchema;

export const consulent: Ik = { gemeente: 'vlietdorp', rollen: ['consulent'] };

export const teamleider: Ik = { gemeente: 'vlietdorp', rollen: ['teamleider'] };

/** Een teamleider die ook consulent is: de kop toont beide lijsten (T5). */
export const consulentEnTeamleider: Ik = { gemeente: 'heuvelstad', rollen: ['consulent', 'teamleider'] };

/** Een beheerder (R-023, ADR-0035): alleen die rol, nooit samen met die van een medewerker (BH2). */
export const beheerder: Ik = { gemeente: 'vlietdorp', rollen: ['beheerder'] };

/** Wie voorstellen van een beheerder beoordeelt, zoals Gijs in Vlietdorp (R-079, ADR-0052). */
export const goedkeurder: Ik = { gemeente: 'vlietdorp', rollen: ['goedkeurder'] };

/** Een beheerder die ook voorstellen van een collega beoordeelt, zoals Greet in Heuvelstad. */
export const beheerderEnGoedkeurder: Ik = { gemeente: 'heuvelstad', rollen: ['beheerder', 'goedkeurder'] };

/** Een jeugdconsulent, zoals Jasmijn in Vlietdorp (R-041 van jeugd, ADR-0042). */
export const jeugdconsulent: Ik = { gemeente: 'vlietdorp', rollen: ['jeugdconsulent'] };

/** Een teamleider van een Jeugdteam, zoals Joost in Vlietdorp. */
export const jeugdteamleider: Ik = { gemeente: 'vlietdorp', rollen: ['jeugdteamleider'] };

/** Een besluitvormer voor Jeugd, zoals Jamila in Vlietdorp (R-043 van jeugd). */
export const jeugdbesluitvormer: Ik = { gemeente: 'vlietdorp', rollen: ['jeugdbesluitvormer'] };

/** Een consulent die in beide domeinen werkt: de kop wisselt tussen de Wmo en Jeugd. */
export const consulentInTweeDomeinen: Ik = { gemeente: 'vlietdorp', rollen: ['consulent', 'jeugdconsulent'] };

/** Een medewerker zonder rol voor de werkplek; de API weigert dan elke melding. */
export const zonderRol: Ik = { gemeente: 'vlietdorp', rollen: [] };

/** Een teamleider die ook toetst en besluit, zoals Tara in Vlietdorp (R-029, R-030). */
export const toetserEnBesluitvormer: Ik = { gemeente: 'vlietdorp', rollen: ['teamleider', 'toetser', 'besluitvormer'] };

/** Alleen toetser. */
export const toetser: Ik = { gemeente: 'vlietdorp', rollen: ['toetser'] };

/** Een teamleider die besluit in een gemeente zonder toets vooraf, zoals Hanna in Heuvelstad. */
export const besluitvormer: Ik = { gemeente: 'heuvelstad', rollen: ['teamleider', 'besluitvormer'] };

/** Een inkomensconsulent, zoals Ivo in Vlietdorp (R-072 van inkomen, ADR-0050). */
export const inkomensconsulent: Ik = { gemeente: 'vlietdorp', rollen: ['inkomensconsulent'] };

/** Een teamleider van een team van Inkomen, zoals Imke in Vlietdorp. */
export const inkomensteamleider: Ik = { gemeente: 'vlietdorp', rollen: ['inkomensteamleider'] };

/** Wie over bijzondere bijstand besluit, zoals Ines in Vlietdorp (R-068 van inkomen). */
export const inkomensbesluitvormer: Ik = { gemeente: 'vlietdorp', rollen: ['inkomensbesluitvormer'] };

/** Wie bijzondere bijstand uitbetaalt, zoals Udo in Vlietdorp (R-069 van inkomen). */
export const uitkeringsadministrateur: Ik = { gemeente: 'vlietdorp', rollen: ['uitkeringsadministrateur'] };

/** Een consulent die in alle drie de domeinen werkt: de kop noemt elk ander domein. */
export const consulentInDrieDomeinen: Ik = {
  gemeente: 'vlietdorp',
  rollen: ['consulent', 'jeugdconsulent', 'inkomensconsulent'],
};

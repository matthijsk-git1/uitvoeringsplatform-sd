import type { Afloop } from './HerverdeelFormulier';
import type { Teamnamen, Zaakwoord } from './teamnamen';

// Wat het scherm zegt nadat het formulier om toe te wijzen of te herverdelen dichtging. Voor de teamwerkvoorraad van de
// Wmo (R-010) en het team van Jeugd (R-041 van jeugd).

export interface Bericht {
  readonly soort: 'bevestiging' | 'fout';
  readonly tekst: string;
}

interface Zaak {
  readonly woord: Zaakwoord;
  readonly zaaknummer: string;
  /** `toegewezen`, `herverdeeld` of `overgedragen` (`handelingVoor` en `OVERDRAGEN`). */
  readonly gedaan: string;
  /** Hoe de lijst op dit scherm heet. */
  readonly lijst: string;
  /** Wat er na afloop opnieuw is opgehaald, als dat geen lijst is. */
  readonly bron?: string;
}

const HANDELING: Readonly<Record<string, string>> = {
  toegewezen: 'Toewijzen',
  herverdeeld: 'Herverdelen',
  overgedragen: 'Overdragen',
};

const fout = (tekst: string): Bericht => ({ soort: 'fout', tekst });

/**
 * `opgehaald` is wat de lijst daarna zegt, of undefined als ze niet opnieuw kon worden opgehaald: dan zegt het bericht
 * dat (review PR #249, punt 1). `ligtBij` is bij wie de zaak nu ligt, of undefined als ze niet meer in de lijst staat.
 */
export function berichtNaAfloop(
  { woord, zaaknummer, gedaan, lijst, bron = 'De lijst' }: Zaak,
  uitkomst: Exclude<Afloop, { soort: 'geannuleerd' }>,
  opgehaald: { readonly ligtBij: string | undefined } | undefined,
  namen: Pick<Teamnamen, 'consulent' | 'team'> | undefined,
): Bericht {
  const handeling = `${HANDELING[gedaan] ?? 'Herverdelen'} van ${woord} ${zaaknummer}`;
  const zaak = `${woord.charAt(0).toUpperCase()}${woord.slice(1)} ${zaaknummer}`;
  switch (uitkomst.soort) {
    case 'herverdeeld':
      return {
        soort: 'bevestiging',
        tekst: `${zaak} is toegewezen aan ` + `${namen?.consulent(uitkomst.consulent) ?? 'een consulent'}.`,
      };
    case 'ander team':
      return {
        soort: 'bevestiging',
        tekst: `${zaak} ligt nu bij ${namen?.team(uitkomst.team) ?? 'een ander team'}. De teamleider van dat team wijst haar toe.`,
      };
    case 'niet gevonden':
      return fout(
        `${handeling} is geweigerd: de ${woord} ligt niet (meer) bij een team waarvan je teamleider bent, of ` +
          (gedaan === 'overgedragen'
            ? 'het gekozen team bestaat niet meer. '
            : 'de gekozen consulent is geen consulent in dat team. ') +
          (opgehaald
            ? `${bron} is opnieuw opgehaald.`
            : `${bron} kon niet opnieuw worden opgehaald; wat er staat, kan verouderd zijn.`),
      );
    case 'veranderd':
      // Besluit 11: de lijst was verouderd. Er is niets gewijzigd; de nieuwe lijst laat zien bij wie ze nu ligt.
      return fout(
        `${handeling} is niet gedaan: de ${woord} ligt intussen bij een andere consulent. ` +
          (opgehaald === undefined
            ? `${bron} kon niet opnieuw worden opgehaald; vernieuw de pagina voordat je het opnieuw probeert.`
            : opgehaald.ligtBij === undefined
              ? `De ${woord} staat niet meer in ${lijst}.`
              : `${bron} is opnieuw opgehaald. Huidige toewijzing: ${opgehaald.ligtBij}.`),
      );
    case 'onzeker':
      return fout(
        `Het is niet zeker of ${woord} ${zaaknummer} is ${gedaan}: er kwam geen duidelijk antwoord. ` +
          (opgehaald
            ? `${bron} is opnieuw opgehaald; kijk daar eerst voordat je het opnieuw probeert.`
            : `${bron} kon ook niet opnieuw worden opgehaald; vernieuw de pagina voordat je het opnieuw probeert.`),
      );
  }
}

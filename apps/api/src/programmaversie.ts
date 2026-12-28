// Welke versie van het programma een besluit maakte (R-030 in docs/context/wmo-aanvraag/regels.md en R-043 in docs/context/jeugd/regels.md;
// ADR-0037, aanvulling 2026-12-25; AUD-073). De waarde komt uit het image: scripts/ci/images.sh geeft bij het bouwen de commit mee.

export const VERSIE_ONBEKEND = 'onbekend';

/** Wat migratie 0084 ook toestaat; zo faalt een verkeerde waarde bij de start en niet pas bij het eerste besluit. */
const VORM = /^[0-9A-Za-z._+-]{1,100}$/;

/** De versie uit `PROGRAMMAVERSIE`; `onbekend` buiten een image, zoals bij `pnpm lokaal`. */
export function leesProgrammaversie(omgeving: Readonly<Record<string, string | undefined>>): string {
  const versie = omgeving['PROGRAMMAVERSIE'];
  if (versie === undefined || versie === '') return VERSIE_ONBEKEND;
  if (!VORM.test(versie)) {
    throw new Error('PROGRAMMAVERSIE mag hoogstens honderd letters, cijfers en de tekens . _ + - hebben');
  }
  return versie;
}

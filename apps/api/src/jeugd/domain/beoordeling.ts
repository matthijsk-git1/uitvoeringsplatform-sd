// R-042 De beoordeling (docs/context/jeugd/regels.md).
// - De volgorde volgt B-063, CRvB 2017 r.o. 4.3.1 [F]: hulpvraag, problemen, nodige hulp naar aard en omvang, eigen
//   mogelijkheden. Een andere wet kan voorgaan: B-024 art. 1.2 [F].
// - De zes onderdelen en het veld voor de betrokkenheid van het kind: eigen productregel [P].
// - Onder wiens verantwoordelijkheid (B-059 art. 5.1.1 [F]): de functie, niet het registratienummer [P].
// Onvolledig opslaan mag; aanbieden vraagt alle delen (J6).

/** De delen in de volgorde van het scherm, met de naam zoals `ontbreekt` ze noemt. */
const DELEN = [
  ['hulpvraag', 'hulpvraag'],
  ['problemen', 'problemen'],
  ['nodigeHulp', 'nodige hulp naar aard en omvang'],
  ['eigenMogelijkheden', 'eigen mogelijkheden van gezin en netwerk'],
  ['andereWet', 'andere wet'],
  ['betrokkenheidKind', 'betrokkenheid van het kind'],
  ['verantwoordelijke', 'verantwoordelijke'],
] as const;

export type Beoordelingsdeel = (typeof DELEN)[number][0];
export type NaamVanDeel = (typeof DELEN)[number][1];

export const BEOORDELINGSDELEN: readonly Beoordelingsdeel[] = DELEN.map(([deel]) => deel);

/** Een deel is leeg als het nog niet is ingevuld. Vrije tekst over een kind: nooit loggen, nooit in de audit. */
export type Beoordeling = Readonly<Record<Beoordelingsdeel, string>>;

export const LEGE_BEOORDELING: Beoordeling = {
  hulpvraag: '',
  problemen: '',
  nodigeHulp: '',
  eigenMogelijkheden: '',
  andereWet: '',
  betrokkenheidKind: '',
  verantwoordelijke: '',
};

/** [P] Grenzen tegen misbruik; zes volle onderdelen passen in de standaardgrens van een verzoek. */
export const MAX_ONDERDEEL = 4000;
export const MAX_VERANTWOORDELIJKE = 100;

export type Beoordelingsfout = 'tekst te lang' | 'verantwoordelijke te lang' | 'verantwoordelijke met een nummer';

export function toetsBeoordeling(
  invoer: Beoordeling,
):
  | { readonly geldig: true; readonly beoordeling: Beoordeling }
  | { readonly geldig: false; readonly fout: Beoordelingsfout } {
  const beoordeling = Object.fromEntries(BEOORDELINGSDELEN.map((d) => [d, invoer[d].trim()])) as unknown as Beoordeling;
  const { verantwoordelijke } = beoordeling;
  if (verantwoordelijke.length > MAX_VERANTWOORDELIJKE) return { geldig: false, fout: 'verantwoordelijke te lang' };
  // Een functie heeft geen cijfers; een registratienummer wel.
  if (/\p{Nd}/u.test(verantwoordelijke)) return { geldig: false, fout: 'verantwoordelijke met een nummer' };
  if (BEOORDELINGSDELEN.some((d) => beoordeling[d].length > MAX_ONDERDEEL)) {
    return { geldig: false, fout: 'tekst te lang' };
  }
  return { geldig: true, beoordeling };
}

/** Wat er nog moet voordat aanbieden kan (V-J12), in de volgorde van het scherm. */
export const ontbreektInBeoordeling = (beoordeling: Beoordeling): NaamVanDeel[] =>
  DELEN.filter(([deel]) => beoordeling[deel].trim() === '').map(([, naam]) => naam);

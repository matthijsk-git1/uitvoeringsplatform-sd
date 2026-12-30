// De stappen zoals de specificatie en het scherm ze noemen, en hoe de API ze noemt (R-083 van wmo-melding, R-084 van jeugd, R-085 van inkomen).
const STAPPEN: Readonly<Record<string, string>> = {
  Toewijzen: 'toewijzen',
  Onderzoek: 'onderzoek',
  'Aanvraag doen': 'aanvraag',
  'Taak afhandelen': 'taak',
  'Besluit voorbereiden': 'voorbereiden',
  'Stukken aanleveren': 'stukken',
  Toetsen: 'toetsen',
  Vaststellen: 'vaststellen',
  'Versturen per post': 'versturen',
  'Antwoord van de aanbieder': 'antwoord',
  Betalen: 'betalen',
};

/** "Onderzoek" -> `onderzoek`. */
export function stapcode(naam: string): string {
  const code = STAPPEN[naam];
  if (code === undefined) throw new Error(`Onbekende stap: ${naam}`);
  return code;
}

/** `onderzoek` -> "Onderzoek". */
export function stapnaam(code: string): string {
  const naam = Object.keys(STAPPEN).find((n) => STAPPEN[n] === code);
  if (naam === undefined) throw new Error(`Onbekende stap: ${code}`);
  return naam;
}

// Het anker van een correctieverzoek op het verslagscherm (`/meldingen/:id/verslag#correctieverzoek-<id>`): de taak op
// de zaak linkt ernaar, en het verslagscherm zet de focus op dat verzoek (V4). Het ID van het verzoek staat alleen in
// het adres, niet als tekst op het scherm.
export const correctieverzoekAnker = (correctieverzoek: string): string => `correctieverzoek-${correctieverzoek}`;

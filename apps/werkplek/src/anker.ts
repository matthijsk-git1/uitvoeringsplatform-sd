// Het anker van een correctieverzoek op het verslagscherm (`/meldingen/:id/verslag#correctieverzoek-<id>`): de taak op
// de zaak linkt ernaar, en het verslagscherm zet de focus op dat verzoek (V4). Het ID van het verzoek staat alleen in
// het adres, niet als tekst op het scherm.
export const correctieverzoekAnker = (correctieverzoek: string): string => `correctieverzoek-${correctieverzoek}`;

/** Alleen als fragment op de link naar Mijn taken. De actuele takenlijst bepaalt of de taak er nog is. */
export const taakAnker = (id: string): string => `taak-${id}`;

/** Het intrekken van een aanvraag op het scherm van het besluit; de zaak linkt ernaar. */
export const INTREKKEN = 'aanvraag-intrekken';

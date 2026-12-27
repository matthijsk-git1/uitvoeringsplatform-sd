// R-060 en R-063 De documenten bij een aanvraag bijzondere bijstand (docs/context/inkomen/regels.md). Het besluit van de Raad voor Rechtsbijstand kan
// altijd; de andere twee alleen als de consulent erom vroeg, zodat er niets binnenkomt wat niet nodig is (B-020 art. 5 lid 1 onder c). De nota van de
// advocaat vraagt hij alleen bij twijfel [P] (U1). Wat een document mag zijn (PDF, JPEG of PNG, hoogstens 5 MB), is voor elk domein gelijk
// (`documentinhoud/`).

export const INKOMENSDOCUMENTSOORTEN = ['besluit van de Raad', 'bewijs van inkomen', 'nota van de advocaat'] as const;
export type Inkomensdocumentsoort = (typeof INKOMENSDOCUMENTSOORTEN)[number];

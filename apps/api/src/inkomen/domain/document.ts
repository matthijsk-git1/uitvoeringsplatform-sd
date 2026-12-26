// R-060 De documenten bij een aanvraag bijzondere bijstand (docs/context/inkomen/regels.md). In deze route is er één soort: het besluit van de Raad
// voor Rechtsbijstand over de toevoeging. Wat een document mag zijn (PDF, JPEG of PNG, hoogstens 5 MB), is voor elk domein gelijk (`documentinhoud/`).

export const INKOMENSDOCUMENTSOORTEN = ['besluit van de Raad'] as const;
export type Inkomensdocumentsoort = (typeof INKOMENSDOCUMENTSOORTEN)[number];

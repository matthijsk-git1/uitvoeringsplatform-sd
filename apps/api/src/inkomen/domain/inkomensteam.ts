// R-072 De rollen in een team van Inkomen (docs/context/inkomen/regels.md). Ze heten zoals de rol in het token (ADR-0042, optie 2A). De
// inkomensbesluitvormer en de uitkeringsadministrateur horen bij de gemeente en niet bij een team (akkoord van Matthijs op 2026-12-26; AUD-104). Eigen productregel [P].

export const INKOMEN_TEAMROLLEN = { behandelt: 'inkomensconsulent', leidt: 'inkomensteamleider' } as const;

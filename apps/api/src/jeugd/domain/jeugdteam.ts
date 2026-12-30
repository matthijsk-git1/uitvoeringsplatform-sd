// R-041 De rollen in een Jeugdteam (docs/context/jeugd/regels.md). Ze heten zoals de rol in het token (ADR-0042, optie 2A). De
// jeugdbesluitvormer hoort bij de gemeente en niet bij een team, net als de besluitvormer van de Wmo. Eigen productregel [P].

export const JEUGD_TEAMROLLEN = { behandelt: 'jeugdconsulent', leidt: 'jeugdteamleider' } as const;

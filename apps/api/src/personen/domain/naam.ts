// R-052 van wmo-melding en R-041 van jeugd: hoe een persoon op het scherm heet. Eigen productregel [P].

/** Voornamen en achternaam (met het voorvoegsel) achter elkaar; leeg als geen van beide bekend is. */
export const naamVan = (
  persoon: { readonly voornamen: string | null; readonly achternaam: string | null } | null,
): string => [persoon?.voornamen, persoon?.achternaam].filter((deel) => deel).join(' ');

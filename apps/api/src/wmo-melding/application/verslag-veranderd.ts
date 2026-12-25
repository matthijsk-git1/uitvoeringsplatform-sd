// GC-209 (R-015, R-017; AUD-025): een reactie of correctieverzoek hoort bij de versie die de inwoner las. Is er intussen een
// nieuwe, dan 409 met de reden als veld, zodat het portaal de nieuwe versie kan tonen.
export class VerslagVeranderd extends Error {
  readonly reden = 'verslag veranderd';

  constructor() {
    super('Er is intussen een nieuwe versie van het verslag');
    this.name = 'VerslagVeranderd';
  }
}

/** De versie die de inwoner las; zonder versie (een scherm van vóór de uitrol) telt de laatste. */
export interface GelezenVersie {
  readonly versie?: number | undefined;
}

export const isVeranderd = ({ versie }: GelezenVersie, laatste: { readonly versie: number }): boolean =>
  versie !== undefined && versie !== laatste.versie;

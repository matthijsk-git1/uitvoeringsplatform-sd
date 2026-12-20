import type { GemeenteId } from '../../gemeente/gemeente.js';

// De poort naar de keten (R-031, R-032, R-033; ADR-0038, optie 5A): een bericht aanbieden en het retourbericht
// ophalen. In de PoC zit er een nagebootste keten achter, in het proces van de verzender; hier komt later een echte
// aansluiting. Er gaat niets echt naar buiten.

/** Wat de keten van een bericht krijgt. De inhoud bevat persoonsgegevens: nooit loggen. */
export interface BerichtVoorDeKeten {
  /** Het interne ID van het bericht in de wachtrij. */
  readonly id: string;
  /** De berichtidentificatie in het bericht zelf (TR056). */
  readonly identificatie: string;
  readonly inhoud: string;
}

/** `aangenomen`: de keten heeft het bericht. `transportfout`: het kwam niet aan, of de keten gaf een technische fout. */
export type Aanbieding = 'aangenomen' | 'transportfout';

export interface Keten {
  /** Biedt het bericht aan. Een fout (ook een exceptie) telt als transportfout; de reden komt nergens terecht. */
  biedAan(gemeente: GemeenteId, bericht: BerichtVoorDeKeten): Promise<Aanbieding>;
  /** Het retourbericht op een aangenomen bericht, in het formaat van de keten; undefined als er (nog) geen is. */
  haalRetourOp(gemeente: GemeenteId, bericht: BerichtVoorDeKeten): Promise<string | undefined>;
}

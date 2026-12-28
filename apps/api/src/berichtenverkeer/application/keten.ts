import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { UitkomstAanbieding } from '../domain/verzending.js';

// De poort naar de keten (R-031, R-032, R-033; ADR-0038, optie 5A): een bericht aanbieden en het retourbericht
// ophalen. In de PoC zit er een nagebootste keten achter, in het proces van de verzender; hier komt later een echte
// aansluiting. Er gaat niets echt naar buiten.

/** Een bericht dat de keten al heeft: genoeg om het antwoord erbij te vinden. Geen persoonsgegevens. */
export interface AangenomenBericht {
  /** Het interne ID van het bericht in de wachtrij. */
  readonly id: string;
  /** De berichtidentificatie in het bericht zelf (TR056). */
  readonly identificatie: string;
}

/** Wat de keten van een bericht krijgt. De inhoud bevat persoonsgegevens: nooit loggen. */
export interface BerichtVoorDeKeten extends AangenomenBericht {
  readonly inhoud: string;
}

/** `aangenomen`: de keten heeft het bericht. `transportfout`: het kwam niet aan, of de keten gaf een technische fout. */
export type Aanbieding = UitkomstAanbieding;

export interface Keten {
  /** Biedt het bericht aan. Een fout (ook een exceptie) telt als transportfout; de reden komt nergens terecht. */
  biedAan(gemeente: GemeenteId, bericht: BerichtVoorDeKeten): Promise<Aanbieding>;
  /** Het retourbericht op een aangenomen bericht, in het formaat van de keten; undefined als er (nog) geen is. */
  haalRetourOp(gemeente: GemeenteId, bericht: AangenomenBericht): Promise<string | undefined>;
}

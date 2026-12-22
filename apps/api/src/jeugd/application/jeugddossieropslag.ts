import type { Bewaarcategorie, Vastleggingsspoor } from '../../archief/domain/bewaartermijn.js';

// Poort naar wat bij het sluiten en bewaren van een dossier hoort (R-046; migratie 0053).

export interface Jeugddossieropslag {
  /** Hoogstens één keer per aanvraag. */
  voegSluitingToe(sluiting: {
    readonly aanvraag: string;
    readonly actor: string;
    /** ISO-tijdstip. */
    readonly tijdstip: string;
    /** Hoeveel antwoorden van de aanbieder er waren toen het systeem keek wat er openstond. */
    readonly retourenGezien: number;
  }): Promise<void>;
  /** Is er een bericht aan de ouder waarover de kennisgever nog niet klaar is? */
  heeftOpenMail(aanvraag: string): Promise<boolean>;
  /** De categorieën van Jeugd in deze gemeente; nooit die van de Wmo. */
  bewaarcategorieen(): Promise<readonly Bewaarcategorie[]>;
  /** Elke auditregel over deze aanvraag en wat erbij hoort. */
  sporen(aanvraag: string): Promise<readonly Vastleggingsspoor[]>;
}

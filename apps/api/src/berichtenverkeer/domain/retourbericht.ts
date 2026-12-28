// R-032 Het retourbericht (docs/context/wmo-aanvraag/regels.md) en R-045 van jeugd (docs/context/jeugd/regels.md): wat de keten
// op een bericht antwoordt, in de woorden van het domein. Voor elk domein gelijk (ADR-0044, optie 1A). Hoe het in XML staat,
// weet alleen de adapter van het formaat.

/** JJJJ-MM-DD, een kalenderdag in Nederlandse tijd. */
type Dag = string;

/**
 * Wat een retourbericht zegt (R-032). [F] B-002 IV028: zonder retourcodes is het heenbericht volledig goedgekeurd;
 * met een code op de header, of met een cliënt erin (OP065: alleen cliënten met een afgekeurde berichtklasse), is het
 * hele bericht afgekeurd (OP286: het geldt dan als niet verzonden).
 */
export interface Retourbericht {
  readonly afzender: string;
  readonly ontvanger: string;
  /** De identificatie en dagtekening van het heenbericht waar dit het antwoord op is. */
  readonly identificatie: string;
  readonly dagtekening: Dag;
  readonly identificatieRetour: string;
  readonly dagtekeningRetour: Dag;
  readonly uitkomst: 'goedgekeurd' | 'afgekeurd';
  /** De codes van de afkeur, elk één keer, zonder de code voor "geen opmerking over deze berichtklasse". */
  readonly retourcodes: readonly string[];
}

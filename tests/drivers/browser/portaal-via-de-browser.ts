import { type EigenZaak, GebruikHetPortaal, type UitkomstInzien, type UitkomstMelden } from '../../dsl/poorten.ts';

// Het portaal in de browser (ADR-0026) heeft nog geen driver voor de specificaties. De scenario's die het portaal
// gebruiken, staan tot dan in ALLEEN_VIA_DE_API (tests/scenarios.ts); komt de browserrun hier toch, dan faalt hij
// hardop in plaats van stil via de API te lopen.

const NOG_NIET = 'De browserdriver voor het portaal volgt in de volgende stap van plan 3.3';

export class GebruikHetPortaalViaDeBrowser extends GebruikHetPortaal {
  meld(): Promise<UitkomstMelden> {
    throw new Error(NOG_NIET);
  }

  eigenZaken(): Promise<readonly EigenZaak[]> {
    throw new Error(NOG_NIET);
  }

  bekijkEigenMelding(): Promise<UitkomstInzien> {
    throw new Error(NOG_NIET);
  }

  bevestigingenBijDeBerichten(): Promise<readonly string[]> {
    throw new Error(NOG_NIET);
  }
}

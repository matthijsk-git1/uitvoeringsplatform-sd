import { eersteWerkdagVanaf, geenWerkdagVolgensAtw } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';

// R-032 De retourtermijn (docs/context/wmo-aanvraag/regels.md). Voor Jeugd dezelfde termijn, op B-061 OP090 (R-045 in
// docs/context/jeugd/regels.md); daarom gedeeld (ADR-0044, optie 1A).
// - [F] B-002, iWmo 3.2 OP090: op elk bericht volgt binnen drie werkdagen na ontvangst een retourbericht; wie het
//   heenbericht stuurde, merkt zelf op dat het ontbreekt.
// - [P] K2: een werkdag is maandag tot en met vrijdag, behalve de feestdagen uit de feestdagentabel van R-001; wat een
//   werkdag is, staat in geen bron ([Q] voor de servicedesk van iStandaarden). Buiten de tabel een fout (ADR-0015).
// - [P] De termijn loopt tot het einde van de derde werkdag na de dag van verzenden; die dag zelf telt niet mee.
// - [P] K3: blijft het retourbericht uit, dan ontstaat de taak op de eerste werkdag na de retourtermijn.
// De peildatum komt binnen als parameter; het domein leest de klok niet.

const WERKDAGEN = 3;

export interface Retourtermijn {
  readonly regel: 'R-032';
  /** De dag waarop de keten het bericht aannam. */
  readonly verzenddag: Kalenderdatum;
  /** De laatste dag van de termijn: de derde werkdag na de dag van verzenden. */
  readonly einddatum: Kalenderdatum;
  /** De eerste werkdag na de termijn: vanaf die dag is er een taak als het retourbericht uitblijft. */
  readonly taakVanaf: Kalenderdatum;
}

export function bepaalRetourtermijn(verzenddag: Kalenderdatum): Retourtermijn {
  let dag = verzenddag;
  for (let geteld = 0; geteld < WERKDAGEN;) {
    dag = plusDagen(dag, 1);
    if (geenWerkdagVolgensAtw(dag) === null) geteld += 1;
  }
  return { regel: 'R-032', verzenddag, einddatum: dag, taakVanaf: eersteWerkdagVanaf(plusDagen(dag, 1)) };
}

/** Is het retourbericht op de peildatum uitgebleven, zodat er een taak hoort te zijn? */
export function retourberichtUitgebleven(verzenddag: Kalenderdatum, peildatum: Kalenderdatum): boolean {
  return peildatum >= bepaalRetourtermijn(verzenddag).taakVanaf;
}

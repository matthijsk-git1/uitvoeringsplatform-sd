import { leesBeheerConfiguratie } from '../gemeente/configuratie.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { maakDatabase } from './inrichten.js';
import { leesFinancieelInstellingen } from './instellingen.js';

// Maakt de database van het nagebootste financiële systeem, voor zover ze er nog niet is (ADR-0049, optie 5A). Met de beheerrol, na de migraties. Gebruik:
//   node dist/financieel-nagebootst/inrichten-cli.js

// Een mens en de scripts lezen deze uitvoer; daarom tekst en geen JSON (ADR-0003, aanvulling 2026-12-25).
log.schrijfTekst();

await maakDatabase(leesFinancieelInstellingen(process.env).database, leesBeheerConfiguratie(process.env));
log.info(GEEN_GEMEENTE, 'nagebootst financieel systeem: database ingericht');

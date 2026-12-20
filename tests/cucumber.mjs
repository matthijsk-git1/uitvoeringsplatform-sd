// Cucumber voert de goedgekeurde specificaties uit (ADR-0016). Alleen de scenario's uit
// scenarios.ts die "uitgevoerd" zijn; strict, dus een ontbrekende stap laat de run falen. De
// browserrun (DRIVER=browser) slaat de scenario's over die alleen via de API kunnen. Met precies SCENARIOS=cluster
// alleen de selectie IN_HET_CLUSTER (ADR-0021, aanvulling 2026-12-12: de job cluster op een pull request); met elke
// andere waarde, of zonder, alles.
import { ALLEEN_VIA_DE_API, IN_HET_CLUSTER, UITGEVOERD } from './scenarios.ts';

const viaDeBrowser = process.env['DRIVER'] === 'browser';
const alleenDeSelectie = process.env['SCENARIOS'] === 'cluster';
const teDraaien = UITGEVOERD.filter(
  (naam) => !(viaDeBrowser && naam in ALLEEN_VIA_DE_API) && (!alleenDeSelectie || IN_HET_CLUSTER.includes(naam)),
);
// Een groene run zegt alleen iets over wat hij draaide (LES-0003).
console.error(
  `Scenario's: ${teDraaien.length} van de ${UITGEVOERD.length} uitgevoerde (${alleenDeSelectie ? 'de selectie IN_HET_CLUSTER' : 'alles'}${viaDeBrowser ? ', via de browser' : ''})`,
);

const exact = (naam) => `^${naam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;

export default {
  paths: ['specificaties/**/*.feature'],
  import: ['stappen/**/*.ts'],
  format: ['@serenity-js/cucumber'],
  strict: true,
  name: teDraaien.map(exact),
};

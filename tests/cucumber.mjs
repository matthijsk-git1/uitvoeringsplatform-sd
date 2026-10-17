// Cucumber voert de goedgekeurde specificaties uit (ADR-0016). Alleen de scenario's uit
// scenarios.ts die "uitgevoerd" zijn; strict, dus een ontbrekende stap laat de run falen. De
// browserrun (DRIVER=browser) slaat de scenario's over die alleen via de API kunnen.
import { ALLEEN_VIA_DE_API, UITGEVOERD } from './scenarios.ts';

const viaDeBrowser = process.env['DRIVER'] === 'browser';
const teDraaien = UITGEVOERD.filter((naam) => !(viaDeBrowser && naam in ALLEEN_VIA_DE_API));

const exact = (naam) => `^${naam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;

export default {
  paths: ['specificaties/**/*.feature'],
  import: ['stappen/**/*.ts'],
  format: ['@serenity-js/cucumber'],
  strict: true,
  name: teDraaien.map(exact),
};

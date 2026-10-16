// Cucumber voert de goedgekeurde specificaties uit (ADR-0016). Alleen de scenario's uit
// scenarios.ts die "uitgevoerd" zijn; strict, dus een ontbrekende stap laat de run falen.
import { UITGEVOERD } from './scenarios.ts';

const exact = (naam) => `^${naam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;

export default {
  paths: ['specificaties/**/*.feature'],
  import: ['stappen/**/*.ts'],
  format: ['@serenity-js/cucumber'],
  strict: true,
  name: UITGEVOERD.map(exact),
};

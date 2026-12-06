import { configure } from '@testing-library/react';
import { vi } from 'vitest';
import { TIJD_PER_TEST_MS, WACHTTIJD_MS } from './tijden';

// Hoe lang `findBy*` en `waitFor` wachten in de componenttests van de werkplek (LES-0018). De standaard van Testing
// Library is 1000 ms op de klok aan de muur, en daar valt in de eerste test van een bestand ook de koude start onder:
// React, de NL DS-componenten en jsdom die voor het eerst renderen. Gemeten op 2026-12-05: het eerste verslag openen
// duurt 226 ms, met de processor vol belast 847 ms; het tweede 46 en 159 ms. Bij nog meer belasting haalt de eerste
// test de 1000 ms niet en faalt met "Unable to find", terwijl het scherm goed is. Een wachttijd die de machine meet en
// niet de werkplek, is een aanname over de machine.
//
// Daarom wachten ze hoogstens 4 seconden, onder de time-out van een test (5 seconden; beide in `tijden.ts`): verschijnt iets nooit, dan
// faalt de test nog steeds met de melding van Testing Library, die zegt waar hij op wachtte. Een groene test wacht
// niet langer dan nu: `findBy*` is klaar zodra het element er staat.

vi.setConfig({ testTimeout: TIJD_PER_TEST_MS });
configure({ asyncUtilTimeout: WACHTTIJD_MS });

import { configure } from '@testing-library/react';
import { vi } from 'vitest';
import { TIJD_PER_TEST_MS, WACHTTIJD_MS } from './tijden';

// Hoe lang `findBy*` en `waitFor` wachten in de componenttests van het portaal, net als in de werkplek (LES-0018). De eerste
// test van een bestand betaalt de koude start van React en jsdom; op een drukke machine duurt die langer dan de standaard
// van 1000 ms, terwijl het scherm goed is. Een groene test wacht niet langer: `findBy*` is klaar zodra het element er staat.

vi.setConfig({ testTimeout: TIJD_PER_TEST_MS });
configure({ asyncUtilTimeout: WACHTTIJD_MS });

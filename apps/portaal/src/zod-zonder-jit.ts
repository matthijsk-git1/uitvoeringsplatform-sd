import { z } from 'zod';

// Zod zonder JIT: de proef met new Function is onder de CSP van het portaal (dreigingsmodel M3)
// een schending, ook al vangt Zod de fout zelf af (LES-0006). Moet vóór elk schema draaien.
z.config({ jitless: true });

import { alsTekst } from '../log/log.js';

/** Een regel uit de log (JSON) als `gemeente: tekst: soort`. Zo vergelijkt een test wat er staat, zonder de tijd en de plek in de code. */
export const logtekst = (regel: string): string => alsTekst(JSON.parse(regel) as Parameters<typeof alsTekst>[0]);

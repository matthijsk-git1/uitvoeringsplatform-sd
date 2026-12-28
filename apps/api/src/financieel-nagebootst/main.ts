import { nuAlsTijdstip } from '../klok.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { Administratie, ROL } from './administratie.js';
import { leesFinancieelInstellingen } from './instellingen.js';
import { maakServer } from './server.js';
import { verbind } from './verbinding.js';

// Het nagebootste financiële systeem (ADR-0049, optie 5A): een eigen proces met een eigen database. Alleen voor deze PoC; er gaat geen geld ergens heen. Stopt
// bij SIGTERM of SIGINT.

const instellingen = leesFinancieelInstellingen(process.env);
const db = verbind(instellingen.database, ROL, instellingen.database.wachtwoord);
const server = maakServer(new Administratie(db, nuAlsTijdstip, instellingen.uitvoerenNaSeconden), (fout) =>
  log.fout(GEEN_GEMEENTE, 'nagebootst financieel systeem: verzoek mislukt', fout),
);

for (const signaal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signaal, () => {
    server.close(() => {
      void db.destroy().then(() => log.info(GEEN_GEMEENTE, 'nagebootst financieel systeem: gestopt'));
    });
    server.closeIdleConnections();
  });
}

server.listen(instellingen.poort, instellingen.host, () =>
  log.info(GEEN_GEMEENTE, `nagebootst financieel systeem: luistert op ${instellingen.host}:${instellingen.poort}`),
);

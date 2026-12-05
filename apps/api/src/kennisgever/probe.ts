import { isLevend, leesHartslag, leesHartslagInstellingen } from './hartslag.js';

// De exec-probe van de kennisgever in het cluster (ADR-0031, aanvulling 2026-12-05): exitcode 0 als de hartslag
// recent is, anders 1. Leest alleen het bestand met het tijdstip; geen database, geen netwerk.

const { pad, intervalSeconden } = leesHartslagInstellingen(process.env);
if (pad === undefined) {
  // eslint-disable-next-line no-console -- de probe heeft geen log; Kubernetes toont deze regel bij de gebeurtenis
  console.error('probe: KENNISGEVER_HARTSLAG ontbreekt');
  process.exit(1);
}
const levend = isLevend(await leesHartslag(pad), Date.now(), intervalSeconden);
if (!levend) {
  // eslint-disable-next-line no-console -- zie hierboven
  console.error('probe: geen recente hartslag van de kennisgever');
}
process.exit(levend ? 0 : 1);

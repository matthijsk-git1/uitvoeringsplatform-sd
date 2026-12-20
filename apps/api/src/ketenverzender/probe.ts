import { isLevend, leesHartslag } from '../kennisgever/hartslag.js';
import { leesKetenverzenderInstellingen } from './instellingen.js';

// De exec-probe van de ketenverzender in het cluster (ADR-0038, optie 4A; zoals de kennisgever, ADR-0031, aanvulling
// 2026-12-05): exitcode 0 als de hartslag recent is, anders 1. Leest alleen het bestand met het tijdstip; geen
// database, geen netwerk.

const { hartslag, intervalSeconden } = leesKetenverzenderInstellingen(process.env);
if (hartslag === undefined) {
  // eslint-disable-next-line no-console -- de probe heeft geen log; Kubernetes toont deze regel bij de gebeurtenis
  console.error('probe: KETENVERZENDER_HARTSLAG ontbreekt');
  process.exit(1);
}
const levend = isLevend(await leesHartslag(hartslag), Date.now(), intervalSeconden);
if (!levend) {
  // eslint-disable-next-line no-console -- zie hierboven
  console.error('probe: geen recente hartslag van de ketenverzender');
}
process.exit(levend ? 0 : 1);

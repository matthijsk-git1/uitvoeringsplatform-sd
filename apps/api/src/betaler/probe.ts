import { isLevend, leesHartslag } from '../kennisgever/hartslag.js';
import { leesBetalerInstellingen } from './instellingen.js';

// De exec-probe van het betaalproces, zoals die van de ketenverzender: exitcode 0 als de hartslag recent is, anders 1. Geen database, geen netwerk.

const { hartslag, intervalSeconden } = leesBetalerInstellingen(process.env);
if (hartslag === undefined) {
  // eslint-disable-next-line no-console -- de probe heeft geen log; Kubernetes toont deze regel bij de gebeurtenis
  console.error('probe: BETALER_HARTSLAG ontbreekt');
  process.exit(1);
}
const levend = isLevend(await leesHartslag(hartslag), Date.now(), intervalSeconden);
if (!levend) {
  // eslint-disable-next-line no-console -- zie hierboven
  console.error('probe: geen recente hartslag van de betaler');
}
process.exit(levend ? 0 : 1);

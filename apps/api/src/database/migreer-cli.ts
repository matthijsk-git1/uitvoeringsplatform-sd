import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { migreerAlleGemeenten } from './migreer.js';

const uitkomsten = await migreerAlleGemeenten(leesConfiguratie(process.env), leesBeheerConfiguratie(process.env));

for (const { gemeente, uitgevoerd, fout } of uitkomsten) {
  if (fout) {
    console.error(`${gemeente}: migratie mislukt: ${fout}`);
  } else if (uitgevoerd.length === 0) {
    console.log(`${gemeente}: al bijgewerkt`);
  } else {
    console.log(`${gemeente}: uitgevoerd: ${uitgevoerd.join(', ')}`);
  }
}

process.exitCode = uitkomsten.some((u) => u.fout) ? 1 : 0;

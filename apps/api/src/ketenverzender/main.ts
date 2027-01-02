import { randomUUID } from 'node:crypto';
import { NagebootsteKeten } from '../berichtenverkeer/adapters/keten/nagebootste-keten.js';
import { rondeLangsDomeinen } from '../berichtenverkeer/application/langs-domeinen.js';
import { leesKetenverzenderConfiguratie } from '../gemeente/configuratie.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { NagebootsteVerzoeken, OntvangstOpslag } from '../jeugd/adapters/database/ontvangst-opslag.js';
import { JeugdverzendOpslag } from '../jeugd/adapters/database/jeugdverzend-opslag.js';
import { IjwBerichten } from '../jeugd/adapters/ijw/ijw-berichten.js';
import { IjwXsd } from '../jeugd/adapters/ijw/xsd.js';
import { jeugdaanwijzingUitDatabase, jeugdkopUitDatabase } from '../jeugd/adapters/keten/aanwijzing.js';
import { Jeugdontvanger } from '../jeugd/application/jeugdontvanger.js';
import { Jeugdverzender } from '../jeugd/application/jeugdverzender.js';
import { schrijfHartslag } from '../kennisgever/hartslag.js';
import { nuAlsTijdstip } from '../klok.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { kiesGezagsbron } from '../personen/adapters/gezagsbron-keuze.js';
import { VerzendOpslag } from '../wmo-aanvraag/adapters/database/verzend-opslag.js';
import { IwmoBerichten } from '../wmo-aanvraag/adapters/iwmo/iwmo-berichten.js';
import { IwmoXsd } from '../wmo-aanvraag/adapters/iwmo/xsd.js';
import { aanwijzingUitDatabase, kopUitDatabase } from '../wmo-aanvraag/adapters/keten/aanwijzing.js';
import { Ketenverzender } from '../wmo-aanvraag/application/ketenverzender.js';
import { meldingsdatumUit } from '../wmo-melding/domain/meldingsdatum.js';
import { leesKetenverzenderInstellingen } from './instellingen.js';

// De ketenverzender (ADR-0038, optie 4A): een eigen proces met hetzelfde image als de API, met de rol
// ketenverzender_<gemeente>. Elke ronde per gemeente de berichten uit de uitgaande wachtrij die te versturen zijn, en
// de retourberichten van wat al is aangenomen. Eerst de verzoeken die aanbieders aan Jeugd stuurden. De keten is nagebootst, in dit proces (optie 5A): er gaat niets naar
// buiten. Stopt netjes bij SIGTERM of SIGINT, na de lopende ronde. De log noemt alleen gemeenten, aantallen en
// interne ID's van berichten, nooit iets uit een bericht (KB-I3). Elke regel begint met de gemeente, of met `-` voor
// het proces zelf (ADR-0003, `log/log.ts`).

const configuratie = leesKetenverzenderConfiguratie(process.env);
const instellingen = leesKetenverzenderInstellingen(process.env);
const databases = new GemeenteDatabases(configuratie);
// De XSD's van iWmo en iJw (ADR-0039, ADR-0044): zonder `scripts/ci/iwmo-xsd.sh` en `ijw-xsd.sh` start de verzender niet.
const xsd = IwmoXsd.laad();
const ijwXsd = IjwXsd.laad();
const berichten = new IwmoBerichten(xsd);
const ijwBerichten = new IjwBerichten(ijwXsd);
const vandaag = () => meldingsdatumUit(nuAlsTijdstip());
const verzendinstellingen = { opnieuwNaSeconden: instellingen.opnieuwNaSeconden };
// De domeinen met berichtenverkeer, na elkaar in elke ronde (ADR-0044, optie 2A).
const verzenders = [
  new Ketenverzender(
    new VerzendOpslag(databases),
    new NagebootsteKeten(berichten, aanwijzingUitDatabase(databases), kopUitDatabase(databases, berichten), vandaag),
    berichten,
    verzendinstellingen,
  ),
  // Jeugd toetst vlak voor elke poging het gezag (R-044 van jeugd): zonder `GEZAGSBRON` start de verzender niet.
  new Jeugdverzender(
    new JeugdverzendOpslag(databases),
    new NagebootsteKeten(ijwBerichten, jeugdaanwijzingUitDatabase(databases), jeugdkopUitDatabase(databases), vandaag),
    ijwBerichten,
    kiesGezagsbron(process.env, databases),
    randomUUID,
    verzendinstellingen,
  ),
];
// Wat aanbieders aan Jeugd stuurden (R-110 van jeugd; ADR-0058): bewaren en het antwoord klaarzetten. Vóór het verzenden, zodat dat antwoord in dezelfde ronde weggaat.
const ontvanger = new Jeugdontvanger(
  new NagebootsteVerzoeken(databases),
  new OntvangstOpslag(databases),
  ijwBerichten,
  randomUUID,
);

// Een fout buiten een ronde (zoals een event zonder luisteraar) stopt het proces. Dan eerst in de log wat het
// was: de soort en de plek, niet de melding zelf, want die kan iets uit een bericht bevatten.
for (const soort of ['uncaughtException', 'unhandledRejection'] as const) {
  process.on(soort, (fout: unknown) => {
    log.fout(GEEN_GEMEENTE, `ketenverzender: gestopt na ${soort}`, fout);
    process.exit(1);
  });
}

let stoppen = false;
let wekken: (() => void) | undefined;
for (const signaal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signaal, () => {
    stoppen = true;
    wekken?.();
  });
}
const wacht = (seconden: number) =>
  new Promise<void>((klaar) => {
    const wekker = setTimeout(klaar, seconden * 1000);
    wekken = () => {
      clearTimeout(wekker);
      klaar();
    };
  });

/** Na de start, na elk bericht en na elke ronde per gemeente, ook een mislukte: de probe in het cluster ziet zo of de lus nog loopt. */
async function klop(): Promise<void> {
  if (instellingen.hartslag === undefined) return;
  try {
    await schrijfHartslag(instellingen.hartslag, Date.now());
  } catch (fout) {
    log.fout(GEEN_GEMEENTE, 'hartslag schrijven mislukt', fout);
  }
}

await klop();
log.info(
  GEEN_GEMEENTE,
  `ketenverzender: elke ${instellingen.intervalSeconden} s, gemeenten ${configuratie.gemeenten.map((g) => g.gemeente).join(', ')}; de keten is nagebootst`,
);
/** Los van het verzenden: mislukt het ontvangen, dan gaat het verzenden door. */
async function ontvang(gemeente: GemeenteId): Promise<void> {
  try {
    const verslag = await ontvanger.ronde(gemeente, nuAlsTijdstip(), klop);
    const { goedgekeurd, afgekeurd, dubbel, onleesbaar } = verslag;
    if (goedgekeurd + afgekeurd + dubbel > 0) {
      log.info(gemeente, `verzoeken ontvangen (goedgekeurd ${goedgekeurd}, afgekeurd ${afgekeurd}, dubbel ${dubbel})`);
    }
    if (onleesbaar > 0)
      log.waarschuwing(gemeente, `verzoeken zonder leesbare afzender: ${onleesbaar}, geen antwoord mogelijk`);
    for (const { bericht, fout } of verslag.mislukt) log.fout(gemeente, `verzoek ${bericht} ontvangen mislukt`, fout);
  } catch (fout) {
    log.fout(gemeente, 'verzoeken ontvangen mislukt', fout);
  }
}

let eerste = true;
while (!stoppen) {
  for (const { gemeente } of configuratie.gemeenten) {
    await ontvang(gemeente);
    try {
      const verslag = await rondeLangsDomeinen(verzenders, gemeente, nuAlsTijdstip(), klop);
      const iets =
        verslag.aangenomen +
          verslag.transportfouten +
          verslag.goedgekeurd +
          verslag.afgekeurd +
          verslag.uitgebleven +
          verslag.nietVerzonden +
          verslag.tegengehouden >
        0;
      if (eerste || iets) {
        log.info(
          gemeente,
          `${eerste ? 'eerste ' : ''}ronde klaar (aangenomen ${verslag.aangenomen}, transportfout ${verslag.transportfouten}, retour goedgekeurd ${verslag.goedgekeurd}, retour afgekeurd ${verslag.afgekeurd}, retour uitgebleven ${verslag.uitgebleven}, niet verzonden ${verslag.nietVerzonden}, tegengehouden ${verslag.tegengehouden})`,
        );
      }
      for (const bericht of verslag.geweigerdeRetourberichten) {
        log.waarschuwing(gemeente, `retourbericht bij ${bericht} geweigerd: ongeldig of niet bij dit bericht`);
      }
      for (const { bericht, fout } of verslag.onverwacht) {
        log.fout(gemeente, `bericht ${bericht} verwerken mislukt`, fout);
      }
    } catch (fout) {
      // De volgende ronde probeert het opnieuw; de wachtrij staat in de database. Niet de melding in de log:
      // die kan iets uit een bericht bevatten (KB-I3).
      log.fout(gemeente, 'ronde mislukt', fout);
    }
    await klop();
  }
  eerste = false;
  if (!stoppen) await wacht(instellingen.intervalSeconden);
}

xsd.sluit();
ijwXsd.sluit();
await databases.onModuleDestroy();
log.info(GEEN_GEMEENTE, 'ketenverzender: gestopt');

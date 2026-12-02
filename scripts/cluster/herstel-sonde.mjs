// De sonde van de herstelpod in scripts/cluster/controleer-afscherming.sh (ADR-0021, aanvulling 2026-12-02). De pod
// krijgt deze tekst mee met `node -e`, gevolgd door de verwachte uitkomst en de doelen:
//   node -e "<deze code>" "open dicht dicht dicht" postgres:5432 keycloak:8443 objectopslag:8443 api:3000
//
// Het beleid voor uitgaand verkeer van een verse pod is niet meteen actief. De sonde herhaalt daarom de ronde tot de
// uitkomst de verwachte is, hoogstens SONDE_MAX_MS (standaard tien seconden). Blijft een doel open dat dicht moet
// zijn, dan meldt de sonde na die tijd de laatste uitkomst en faalt de controle. Ze schrijft twee regels:
//   sonde <open of dicht per doel>
//   rondes <aantal>
// Geen import bovenaan: `node -e` leest dit als CommonJS. Getest in scripts/ci/test-herstel-sonde.mjs.
(async () => {
  const net = await import('node:net');
  const [verwacht, ...doelen] = process.argv.slice(1);
  const maximum = Number(process.env.SONDE_MAX_MS ?? 10_000);
  const perVerbinding = Number(process.env.SONDE_TIMEOUT_MS ?? 3_000);
  const pauze = Number(process.env.SONDE_PAUZE_MS ?? 1_000);

  const probeer = (doel) =>
    new Promise((klaar) => {
      const [host, poort] = doel.split(':');
      const socket = net.connect(Number(poort), host);
      socket.setTimeout(perVerbinding);
      socket.on('connect', () => {
        socket.destroy();
        klaar('open');
      });
      for (const gebeurtenis of ['timeout', 'error']) {
        socket.on(gebeurtenis, () => {
          socket.destroy();
          klaar('dicht');
        });
      }
    });
  const ronde = async () => (await Promise.all(doelen.map(probeer))).join(' ');

  const begin = Date.now();
  let rondes = 1;
  let uitkomst = await ronde();
  while (uitkomst !== verwacht && Date.now() - begin < maximum) {
    await new Promise((verder) => setTimeout(verder, pauze));
    uitkomst = await ronde();
    rondes += 1;
  }
  console.log(`sonde ${uitkomst}`);
  console.log(`rondes ${rondes}`);
})();

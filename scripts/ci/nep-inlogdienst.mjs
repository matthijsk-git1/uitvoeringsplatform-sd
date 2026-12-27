// Een nagebootste inlogdienst voor scripts/ci/test-volume.sh: net genoeg om de gebouwde API tokens te laten controleren, zonder
// Docker. Elke realm heeft een eigen sleutel, zoals in Keycloak. Alleen op 127.0.0.1, en alleen voor een proef met synthetische
// gegevens; de echte Keycloak toetst authenticatie.integratie.test.ts in de job omgeving. Gebruik:
//   node scripts/ci/nep-inlogdienst.mjs <gemeente> …     # schrijft de poort naar stdout
//   GET /token/<gemeente>?sub=<id>&rol=<rol>             # een token voor deze medewerker
import { generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from 'node:http';

const sleutels = new Map(
  process.argv.slice(2).map((gemeente) => [gemeente, generateKeyPairSync('rsa', { modulusLength: 2048 })]),
);
if (sleutels.size === 0) {
  console.error('gebruik: nep-inlogdienst.mjs <gemeente> …');
  process.exit(2);
}
const deel = (waarde) => Buffer.from(JSON.stringify(waarde)).toString('base64url');

function token(gemeente, sleutel, sub, rol, basis) {
  const nu = Math.floor(Date.now() / 1000);
  const inhoud = {
    iss: `${basis}/realms/${gemeente}`,
    aud: 'uitvoeringsplatform-api',
    sub,
    iat: nu,
    exp: nu + 3600,
    realm_access: { roles: [rol] },
  };
  const tekst = `${deel({ alg: 'RS256', kid: gemeente })}.${deel(inhoud)}`;
  return `${tekst}.${sign('sha256', Buffer.from(tekst), sleutel.privateKey).toString('base64url')}`;
}

const server = createServer((verzoek, antwoord) => {
  const basis = `http://127.0.0.1:${server.address().port}`;
  const url = new URL(verzoek.url ?? '/', basis);
  const certs = /^\/realms\/([a-z_]+)\/protocol\/openid-connect\/certs$/.exec(url.pathname)?.[1];
  const voor = /^\/token\/([a-z_]+)$/.exec(url.pathname)?.[1];
  const sleutel = sleutels.get(certs ?? voor ?? '');
  if (sleutel === undefined) {
    antwoord.writeHead(404);
    return antwoord.end();
  }
  if (certs !== undefined) {
    const jwk = { ...sleutel.publicKey.export({ format: 'jwk' }), kid: certs, alg: 'RS256', use: 'sig' };
    antwoord.writeHead(200, { 'content-type': 'application/json' });
    return antwoord.end(JSON.stringify({ keys: [jwk] }));
  }
  antwoord.writeHead(200, { 'content-type': 'text/plain' });
  return antwoord.end(
    token(voor, sleutel, url.searchParams.get('sub') ?? '', url.searchParams.get('rol') ?? '', basis),
  );
});
server.listen(0, '127.0.0.1', () => console.log(server.address().port));

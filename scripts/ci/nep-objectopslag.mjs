// Een nagebootste objectopslag voor scripts/ci/test-herstel-register.sh: net genoeg S3 om het gebouwde beheercommando dat
// vernietigt en herstel-cli te laten schrijven en lezen, zonder Docker. Houdt de objecten bij als bestanden in een map, en
// laat zoals start.sh (infra/compose/objectopslag) de sleutel `register` alleen lezen, en alleen in een bucket `register-…`.
// De echte SeaweedFS toetst apps/api/src/objectopslag/register.integratie.test.ts. Gebruik:
//   node scripts/ci/nep-objectopslag.mjs <map>    # schrijft de poort naar stdout
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';

const map = process.argv[2];
if (map === undefined) {
  console.error('gebruik: nep-objectopslag.mjs <map>');
  process.exit(2);
}
const NAAM = /^[A-Za-z0-9._-]+$/;

const server = createServer((verzoek, antwoord) => {
  const stukken = [];
  verzoek.on('data', (stuk) => stukken.push(stuk));
  verzoek.on('end', () => {
    const url = new URL(verzoek.url ?? '/', 'http://nep');
    const [, bucket = '', sleutel = ''] = url.pathname.split('/');
    const wie = /Credential=([^/]+)\//.exec(verzoek.headers.authorization ?? '')?.[1];
    const klaar = (status, inhoud = '') => {
      antwoord.writeHead(status, { 'content-type': 'application/xml' });
      antwoord.end(inhoud);
    };
    const mag = wie === 'beheer' || (wie === 'register' && verzoek.method === 'GET' && bucket.startsWith('register-'));
    if (!mag) return klaar(403, '<Error><Code>AccessDenied</Code></Error>');
    if (!NAAM.test(bucket) || (sleutel !== '' && !NAAM.test(sleutel))) return klaar(400);
    const pad = join(map, bucket, sleutel);
    if (verzoek.method === 'PUT') {
      mkdirSync(dirname(pad), { recursive: true });
      writeFileSync(pad, Buffer.concat(stukken));
      return klaar(200);
    }
    if (verzoek.method === 'DELETE') {
      rmSync(pad, { force: true });
      return klaar(204);
    }
    if (url.searchParams.has('versions')) {
      const prefix = url.searchParams.get('prefix') ?? '';
      const versie = existsSync(join(map, bucket, prefix))
        ? `<Version><Key>${prefix}</Key><VersionId>1</VersionId></Version>`
        : '';
      return klaar(
        200,
        `<ListVersionsResult><IsTruncated>false</IsTruncated>${NAAM.test(prefix) ? versie : ''}</ListVersionsResult>`,
      );
    }
    if (!existsSync(pad)) return klaar(404, '<Error><Code>NoSuchKey</Code></Error>');
    return klaar(200, readFileSync(pad));
  });
});
server.listen(0, '127.0.0.1', () => console.log(server.address().port));

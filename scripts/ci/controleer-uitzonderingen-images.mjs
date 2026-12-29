// Bewaakt de uitzonderingen voor de scan van de images van anderen en van de eigen images
// (scripts/ci/trivy/uitzonderingen-images.yaml, ADR-0022). Trivy leest dat bestand met --ignorefile.
// Trivy kent een reden (statement) en een einddatum (expired_at), maar eist ze niet. Deze controle
// eist ze wel: elke uitzondering heeft een reden en een einddatum, en is niet verlopen. Na de
// einddatum telt Trivy de bevinding zelf weer mee; deze controle vraagt dan om opruimen of om
// verlengen met akkoord. Draait in pnpm controle en vóór de scan.
//
// De einddatum ligt hoogstens 30 dagen na vandaag, en hoogstens 14 dagen voor een uitzondering onder
// een kop "# Eigen images" (ADR-0022, aanvulling 2026-12-03). De grens telt vanaf vandaag, niet vanaf
// het akkoord: zo kan een regel niet stil worden verlengd. Een kop is een commentaarregel met twee
// spaties ervoor, tussen de uitzonderingen; hij geldt tot de volgende kop.
//
// Het bestand heeft een vaste vorm, zodat deze controle het zonder YAML-bibliotheek kan lezen:
// alleen de sleutel vulnerabilities, elke uitzondering begint met "- id:", velden met vier spaties
// ervoor, vervolgregels (een lange reden, een lijst purls) met zes. De einddatum als jjjj-mm-dd
// zonder aanhalingstekens, zoals in de documentatie van Trivy.
//
// Ook: is de Trivy uit scripts/ci/trivy/compose.yml nagekeken op hoe hij dat bestand leest? De regel "# nagekeken:" daar
// noemt de laatst nagekeken versie. Hoogt Dependabot Trivy op, dan faalt deze controle tot iemand het heeft nagegaan
// (ADR-0022, aanvulling 2026-12-29).
//
// CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/`)
  : new URL('../../', import.meta.url);
const BESTAND = 'scripts/ci/trivy/uitzonderingen-images.yaml';

const TRIVY = 'scripts/ci/trivy/compose.yml';

const MAX_DAGEN = 30;
const MAX_DAGEN_EIGEN = 14;
const KOP_EIGEN = /^ {2}# Eigen images\b/;

const fouten = [];
const uitzonderingen = [];
if (!existsSync(new URL(BESTAND, root))) {
  fouten.push(`${BESTAND} ontbreekt`);
} else {
  let huidige = null;
  let laatsteVeld = null;
  let eigen = false;
  const regels = readFileSync(new URL(BESTAND, root), 'utf8').split('\n');
  for (const [i, regel] of regels.entries()) {
    const waar = `${BESTAND} r${i + 1}`;
    if (/^ {2}#/.test(regel)) eigen = KOP_EIGEN.test(regel);
    if (/^\s*(#.*)?$/.test(regel)) continue;
    const sleutel = regel.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (sleutel) {
      if (sleutel[1] !== 'vulnerabilities') {
        fouten.push(`${waar}: ${sleutel[1]}: alleen vulnerabilities (de scan zoekt alleen kwetsbaarheden)`);
      } else if (sleutel[2] !== '' && sleutel[2] !== '[]') {
        fouten.push(`${waar}: verwacht "vulnerabilities:" met een lijst eronder, of "vulnerabilities: []"`);
      }
      huidige = null;
      continue;
    }
    const item = regel.match(/^ {2}- ([A-Za-z_]+):\s*(.*)$/);
    if (item) {
      if (item[1] !== 'id') {
        fouten.push(`${waar}: uitzondering begint niet met id`);
        huidige = null;
        continue;
      }
      huidige = { id: item[2].trim(), velden: {}, eigen };
      uitzonderingen.push(huidige);
      laatsteVeld = 'id';
      continue;
    }
    const veld = regel.match(/^ {4}([A-Za-z_]+):\s*(.*)$/);
    if (veld && huidige) {
      laatsteVeld = veld[1];
      huidige.velden[laatsteVeld] = veld[2].trim();
      continue;
    }
    if (/^ {6}\S/.test(regel) && huidige) {
      huidige.velden[laatsteVeld] = `${huidige.velden[laatsteVeld] ?? ''} ${regel.trim()}`;
      continue;
    }
    fouten.push(`${waar}: onverwachte regel (zie de vorm bovenin ${import.meta.url.split('/').pop()})`);
  }
}

// Vandaag in UTC: Trivy vergelijkt expired_at (middernacht UTC) met nu. Op de einddatum geldt de
// uitzondering dus al niet meer.
const vandaag = new Date().toISOString().slice(0, 10);
// 2099-02-30 past in het patroon, maar bestaat niet.
const bestaandeDatum = (tekst) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tekst)) return false;
  const datum = new Date(`${tekst}T00:00:00Z`);
  return !Number.isNaN(datum.getTime()) && datum.toISOString().slice(0, 10) === tekst;
};
const dagenNaVandaag = (tekst) =>
  Math.round((Date.parse(`${tekst}T00:00:00Z`) - Date.parse(`${vandaag}T00:00:00Z`)) / 864e5);
for (const { id, velden, eigen } of uitzonderingen) {
  const naam = id || '(zonder id)';
  if (!id) fouten.push(`${naam}: geen id`);
  // ">-" of "|" alleen is een lege reden.
  const reden = (velden.statement ?? '')
    .replace(/^[>|][-+]?/, '')
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!reden) fouten.push(`${naam}: geen reden (statement)`);
  const einde = velden.expired_at;
  if (einde === undefined) {
    fouten.push(`${naam}: geen einddatum (expired_at)`);
  } else if (!bestaandeDatum(einde)) {
    fouten.push(`${naam}: einddatum ${einde} is geen datum (jjjj-mm-dd)`);
  } else if (einde <= vandaag) {
    fouten.push(`${naam}: verlopen op ${einde}; weghalen, of verlengen met akkoord van de eigenaar`);
  } else {
    const max = eigen ? MAX_DAGEN_EIGEN : MAX_DAGEN;
    if (dagenNaVandaag(einde) > max) {
      fouten.push(
        `${naam}: einddatum ${einde} ligt verder dan ${max} dagen na vandaag${eigen ? ' (eigen image)' : ''}; ` +
          'hoogstens zo ver, met akkoord van de eigenaar (ADR-0022)',
      );
    }
  }
}

if (!existsSync(new URL(TRIVY, root))) {
  fouten.push(`${TRIVY} ontbreekt`);
} else {
  const tekst = readFileSync(new URL(TRIVY, root), 'utf8');
  const versie = tekst.match(/^\s*image:\s*aquasec\/trivy:(\d+\.\d+\.\d+)@/m)?.[1];
  const nagekeken = tekst.match(/^# nagekeken: (\d+\.\d+\.\d+)$/m)?.[1];
  if (versie === undefined) {
    fouten.push(`${TRIVY}: geen image aquasec/trivy met een versie en een digest`);
  } else if (versie !== nagekeken) {
    fouten.push(
      `${TRIVY}: Trivy ${versie} is niet nagekeken (nagekeken: ${nagekeken ?? 'geen'}); ga na of statement, expired_at en ` +
        'een purl nog werken zoals nu, en zet daarna de versie bij "# nagekeken:" (ADR-0022, aanvulling 2026-12-29)',
    );
  }
}

if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${uitzonderingen.length} uitzondering(en) voor de images, elk met reden en einddatum`);

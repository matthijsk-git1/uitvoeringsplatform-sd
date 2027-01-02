import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useEffect, useState } from 'react';
import { haalRaadplegingen, type Raadpleging } from './bff';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';
import './raadplegingen.css';

// P5 Wie zag mijn gegevens (R-024, ADR-0036; docs/ontwerp/plan-wie-zag-mijn-gegevens.md, WZ1 tot en met WZ12). Per dag:
// datum, de rol (geen naam, geen team), bekeken of vastgelegd, het aantal keer en het doel in gewone taal (WZ9), en de
// melding als de regel daarbij hoort. Bij een verstrekking aan de aanbieder ook diens naam (R-031 van wmo-aanvraag, K6). De API beslist wat er staat; het scherm toont het. Een lijst, geen tabel (besluit
// Matthijs, 2026-12-06). Bijzondere bijstand staat ertussen, met de aanvraag erbij (R-072 van inkomen), en ook jeugdhulp die de
// inwoner zelf voor een kind aanvroeg (R-037 en R-039 van jeugd). Onderaan wat er niet staat (WZ1, WZ5, WZ7 B), ook van Jeugd (AUD-035). Die zinnen
// staan er voor iedereen, en zeggen dus niets over wie er een aanvraag heeft of wie er gezag heeft (JG-I1).

const ROL: Record<Raadpleging['rol'], string> = {
  consulent: 'Consulent Wmo',
  teamleider: 'Teamleider',
  // [P] De rollen van stap 8 (R-029, R-030), in gewone taal en zonder naam.
  toetser: 'Medewerker die het besluit controleert',
  besluitvormer: 'Medewerker die het besluit neemt',
  // [P] Bijzondere bijstand (R-072 van inkomen), op dezelfde manier.
  inkomensconsulent: 'Consulent bijzondere bijstand',
  inkomensteamleider: 'Teamleider',
  inkomensbesluitvormer: 'Medewerker die het besluit neemt',
  uitkeringsadministrateur: 'Medewerker die de betaling regelt',
  // [P] Jeugdhulp (R-041 van jeugd), op dezelfde manier.
  jeugdconsulent: 'Consulent jeugdhulp',
  jeugdteamleider: 'Teamleider',
  jeugdbesluitvormer: 'Medewerker die het besluit neemt',
  automatisch: 'Automatisch',
  beheer: 'Beheer',
  'melder namens': 'De persoon die namens u meldde',
  overig: 'Overig',
};

const WAT: Record<Raadpleging['wat'], string> = {
  bekeken: 'Bekeken',
  vastgelegd: 'Vastgelegd',
  // R-031 (GC-170): de gegevens gingen naar de aanbieder; de naam van de aanbieder staat erbij als de API hem geeft.
  verstrekt: 'Verstrekt',
};

/** "Verstrekt aan <aanbieder>" bij een verstrekking, anders alleen het woord. */
const wat = (r: Raadpleging): string =>
  r.wat === 'verstrekt' && r.aanbieder !== undefined ? `${WAT.verstrekt} aan ${r.aanbieder}` : WAT[r.wat];

/** De melding of de aanvraag waar een regel bij hoort, zoals het in een zin staat; null als er geen bij hoort. */
function zaakBij(r: Raadpleging): string | null {
  if (r.bijstandsaanvraagdatum !== undefined)
    return `uw aanvraag voor bijzondere bijstand van ${datum(r.bijstandsaanvraagdatum)}`;
  if (r.jeugdaanvraagdatum !== undefined && r.voornaam !== undefined)
    return `uw aanvraag jeugdhulp voor ${r.voornaam} van ${datum(r.jeugdaanvraagdatum)}`;
  return r.meldingsdatum === null ? null : `uw melding van ${datum(r.meldingsdatum)}`;
}

/** De regels per dag. De API geeft de nieuwste dag eerst, dus de regels van één dag staan bij elkaar. */
function perDag(regels: readonly Raadpleging[]): { dag: string; regels: Raadpleging[] }[] {
  const dagen: { dag: string; regels: Raadpleging[] }[] = [];
  for (const regel of regels) {
    const laatste = dagen.at(-1);
    if (laatste?.dag === regel.datum) laatste.regels.push(regel);
    else dagen.push({ dag: regel.datum, regels: [regel] });
  }
  return dagen;
}

type Stand = { soort: 'laden' } | { soort: 'geladen'; regels: Raadpleging[] } | { soort: 'fout' };

export function RaadplegingenScherm() {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalRaadplegingen().then(
      (regels) => zetStand({ soort: 'geladen', regels }),
      () => zetStand({ soort: 'fout' }),
    );
  }, []);

  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
      </Paragraph>
      <Schermkop titel="Wie zag mijn gegevens?" />
      <Paragraph>
        Elke keer dat de gemeente uw gegevens bekijkt, vastlegt of aan een zorgaanbieder geeft, leggen we vast wanneer,
        in welke rol en waarvoor. Hieronder ziet u dat per dag.
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De lijst kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'geladen' && stand.regels.length === 0 && <Paragraph>Er staat nog niets in de lijst.</Paragraph>}
      {stand.soort === 'geladen' && stand.regels.length > 0 && <Lijst regels={stand.regels} />}
      <Mededeling soort="info">
        <p>Namen van medewerkers staan hier niet. Wat u zelf in het portaal deed, staat hier ook niet.</p>
        <p>Een aanvraag voor jeugdhulp staat hier alleen als u die zelf deed en nu voor het kind mag handelen.</p>
        <p>
          Deed een andere ouder de aanvraag, vroeg een aanbieder om de hulp na een verwijzing van een arts, is het kind
          twaalf jaar of ouder, of weten we niet zeker of u voor het kind mag handelen? Dan staat de hulp er niet in. De
          gemeente helpt u dan verder.
        </p>
        <p>De gemeente maakt reservekopieën van alle gegevens; die staan ook niet in deze lijst.</p>
        <p>
          De gemeente controleert soms alle berekeningen van bijzondere bijstand tegelijk; die controle staat hier niet.
        </p>
        <p>Klopt er iets niet? Neem contact op met de gemeente.</p>
      </Mededeling>
    </>
  );
}

/** Eén kaart per dag. Bij meer dan één melding of aanvraag kan de inwoner er een kiezen; dat gaat over wat al is opgehaald. */
function Lijst({ regels }: { regels: readonly Raadpleging[] }) {
  const [gekozen, zetGekozen] = useState('');
  const zaken = [...new Set(regels.flatMap((r) => zaakBij(r) ?? []))];
  const getoond = gekozen === '' ? regels : regels.filter((r) => zaakBij(r) === gekozen);
  return (
    <>
      {zaken.length > 1 && (
        <Veld id="raadplegingen-melding" label="Toon">
          {(koppeling) => (
            <Keuzelijst
              koppeling={koppeling}
              leeg="Alles"
              opties={zaken.map((zaak) => ({ waarde: zaak, label: `Alleen ${zaak}` }))}
              gekozen={gekozen}
              onKies={zetGekozen}
            />
          )}
        </Veld>
      )}
      <ul className="uitvoeringsplatform-kaarten" aria-label="Wie uw gegevens zag">
        {perDag(getoond).map(({ dag, regels: vanDieDag }) => (
          <li key={dag}>
            <Heading level={2}>{datum(dag)}</Heading>
            <ul className="raadplegingen">
              {vanDieDag.map((r, plek) => (
                // Geen ID (R-024). Twee meldingen van dezelfde dag geven dezelfde velden; de volgorde komt van de API en
                // de lijst verandert niet terwijl hij openstaat, dus de plek maakt de sleutel uniek.
                <li key={`${plek}|${r.rol}|${r.wat}|${r.doel}`}>
                  <p className="raadplegingen__wie">{ROL[r.rol]}</p>
                  <p>
                    {wat(r)}, {r.aantal} keer
                  </p>
                  <p className="raadplegingen__waarvoor">Waarvoor: {r.doel}</p>
                  {zaakBij(r) !== null && <p className="raadplegingen__waarvoor">Bij {zaakBij(r)}</p>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}

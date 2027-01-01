import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { haalZakenInStap, type Stapdomein, type ZakenInStap } from './bff/stappen';
import { useFocusNa } from './focus-na';
import { paginaVan } from './lijst';
import { Bladeren, LIJST_ID, Lijstkaart } from './Lijstdelen';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';
import { inDagen, STAPNAAM } from './StappenScherm';
import { stappenpad } from './Teamtabs';
import { TermijnBadge } from './Termijn';
import './werkvoorraad.css';

// De zaken in één stap van één team (ADR-0053), de langst wachtende bovenaan: `:team/:stap` onder het adres van `./StappenScherm.tsx`. Alleen het
// zaaknummer, de dagen en de termijn: wie de zaak heeft, staat er met opzet niet bij. Een auditregel per zaak.

const KOLOMMEN = [
  { kop: 'Zaak', smal: 'vrij', heel: true },
  { kop: 'Ligt hier' },
  { kop: 'Termijn' },
  { kop: 'Uiterlijk' },
] as const;

type Zaak = ZakenInStap['zaken'][number];

/**
 * Zolang de inwoner stukken aanlevert, staat de termijn stil en is de laatste dag nog niet bekend (R-063 van inkomen, R-090 van wmo-aanvraag;
 * `./Aanvraagtermijn.tsx`). Niet als ze al voorbij was toen de gemeente erom vroeg: dan geeft de API de dagen.
 */
const staatStil = ({ termijnstatus }: Zaak, stap: ZakenInStap['stap']): boolean =>
  termijnstatus === 'staat stil' || (stap === 'stukken' && termijnstatus === null);

const zonderDatum = ({ termijn }: Zaak, stil: boolean): string =>
  stil ? 'nog niet bekend' : termijn === null ? 'Geen termijn' : 'onbekend';

function Termijncel({ zaak, stil }: { zaak: Zaak; stil: boolean }) {
  const { termijn, termijnstatus, resterendeDagen } = zaak;
  if (stil) return 'staat stil, wacht op stukken';
  if (termijn === null) return 'Geen termijn';
  if (termijnstatus === null) return 'onbekend';
  return <TermijnBadge melding={{ termijn, termijnstatus, resterendeDagen }} />;
}

export function ZakenInStapScherm({
  domein,
  team,
  stap,
  peildatum,
}: {
  domein: Stapdomein;
  team: string;
  stap: string;
  peildatum?: string | undefined;
}) {
  const [stand, zetStand] = useState<ZakenInStap | 'fout' | 'niet gevonden'>();
  const [gevraagd, blader] = useState(0);
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    void haalZakenInStap(domein, team, stap, peildatum)
      .then((gevonden) => gevonden ?? ('niet gevonden' as const))
      .catch(() => 'fout' as const)
      .then((uitkomst) => {
        if (actief) zetStand(uitkomst);
      });
    return () => {
      actief = false;
    };
  }, [domein, team, stap, peildatum]);

  const lijst = typeof stand === 'object' ? stand : undefined;
  const titel = lijst ? `${STAPNAAM[lijst.stap]}, ${lijst.team.naam}` : 'Zaken in een stap';
  const pagina = paginaVan(lijst?.zaken ?? [], gevraagd);
  return (
    <div className="werkvoorraad">
      <Paragraph>
        <Link href={metPeildatum(stappenpad(domein), peildatum)}>Terug naar waar het werk ligt</Link>
      </Paragraph>
      <div className="werkvoorraad__titel">
        <Schermkop titel={titel} />
        {lijst && <span>Peildatum {datum(lijst.peildatum)}.</span>}
      </div>
      <div role="status">{stand === undefined && <Paragraph>Zaken ophalen…</Paragraph>}</div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De zaken in deze stap konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze stap is niet gevonden, of je bent geen teamleider van dit team.
        </Mededeling>
      )}
      {lijst && lijst.zaken.length === 0 && <Paragraph>Er liggen geen zaken meer in deze stap.</Paragraph>}
      {lijst && lijst.zaken.length > 0 && (
        <Lijstkaart
          titel="Zaken in deze stap"
          kop={`${lijst.zaken.length === 1 ? '1 zaak' : `${lijst.zaken.length} zaken`}, de langst wachtende bovenaan`}
        >
          <Tabel
            variant="overzicht"
            bijschrift="Zaken in deze stap, de langst wachtende bovenaan"
            bijschriftVerborgen
            kolommen={KOLOMMEN}
            rijen={pagina.regels.map((z) => ({
              sleutel: z.zaaknummer,
              cellen: [
                <strong key="nummer">{z.zaaknummer}</strong>,
                inDagen(z.dagen),
                <Termijncel key="termijn" zaak={z} stil={staatStil(z, lijst.stap)} />,
                z.einddatum === null ? (
                  zonderDatum(z, staatStil(z, lijst.stap))
                ) : (
                  <time key="einde" dateTime={z.einddatum}>
                    {datum(z.einddatum)}
                  </time>
                ),
              ],
            }))}
          />
          <Bladeren
            pagina={pagina}
            geblokkeerd={false}
            onBlader={(nummer) => {
              blader(nummer);
              focusNa(LIJST_ID);
            }}
          />
        </Lijstkaart>
      )}
    </div>
  );
}

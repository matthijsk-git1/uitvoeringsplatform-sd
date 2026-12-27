import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useRef, useState } from 'react';
import { metPeildatum } from './adres';
import { type Afgerond, haalAfgerond } from './bff/werkvoorraad';
import { useFocusNa } from './focus-na';
import { paginaVan, pastBijZoekterm, zoeksleutel } from './lijst';
import { Bladeren, LIJST_ID, Lijstfilters, Lijstkaart, telling, Zoekveld } from './Lijstdelen';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';
import { AFGEROND_ANKER } from './werkvoorraadselectie';
import { Werkvoorraadtabs } from './Werkvoorraadtabs';
import './werkvoorraad.css';

// De lijst Afgerond van de consulent (R-004, AUD-065): de eigen meldingen die de afgelopen zes weken zijn afgerond, zo lang duurt de
// bezwaartermijn. `GET /api/werkvoorraad/afgerond`, met een auditregel per melding. Er loopt geen termijn meer, dus ook geen badge.

const KOLOMMEN = [
  { kop: 'Melding', smal: 'vrij', heel: true },
  { kop: 'Gemeld op' },
  { kop: 'Afgerond op' },
  { kop: 'Hoe afgerond' },
] as const;

export function AfgerondScherm({ peildatum }: { peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Afgerond | 'fout'>();
  const [zoektekst, zetZoektekst] = useState('');
  const [gevraagd, blader] = useState(0);
  const zoekveld = useRef<HTMLInputElement>(null);
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    void haalAfgerond(peildatum)
      .catch(() => 'fout' as const)
      .then((lijst) => {
        if (actief) zetStand(lijst);
      });
    return () => {
      actief = false;
    };
  }, [peildatum]);

  const afgerond = stand === 'fout' ? undefined : stand;
  const zaken = afgerond?.zaken ?? [];
  const selectie = zaken.filter((z) => pastBijZoekterm(z.zaaknummer, zoeksleutel(zoektekst)));
  const pagina = paginaVan(selectie, gevraagd);
  return (
    <div className="werkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Werkvoorraad, afgerond">
          Werkvoorraad<span className="uitvoeringsplatform-verborgen">, afgerond</span>
        </Schermkop>
        {afgerond && <span>Peildatum {datum(afgerond.peildatum)}.</span>}
      </div>
      <div role="status">{stand === undefined && <Paragraph>Afgeronde meldingen laden…</Paragraph>}</div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De afgeronde meldingen konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {zaken.length > 0 && (
        <Lijstfilters geblokkeerd={false}>
          <Zoekveld
            veld={zoekveld}
            tekst={zoektekst}
            onZoek={(tekst) => {
              zetZoektekst(tekst);
              blader(0);
            }}
          />
        </Lijstfilters>
      )}
      {stand !== undefined && (
        <Lijstkaart
          titel="Afgeronde meldingen"
          tabbladen={<Werkvoorraadtabs huidig="Afgerond" peildatum={peildatum} />}
          kop={
            selectie.length > 0
              ? `${telling(selectie.length, zaken.length, 'melding')}, het laatst afgerond bovenaan`
              : undefined
          }
        >
          {afgerond && <Paragraph>Een melding blijft hier nog zes weken staan nadat ze is afgerond.</Paragraph>}
          {afgerond && zaken.length === 0 && (
            <Paragraph>Er zijn geen meldingen van jou die de afgelopen zes weken zijn afgerond.</Paragraph>
          )}
          {zaken.length > 0 && selectie.length === 0 && (
            <p role="status">Geen meldingen gevonden. Controleer het zaaknummer of maak het zoekveld leeg.</p>
          )}
          {selectie.length > 0 && (
            <>
              <Tabel
                variant="overzicht"
                bijschrift="Afgeronde meldingen, het laatst afgerond bovenaan"
                bijschriftVerborgen
                kolommen={KOLOMMEN}
                rijen={pagina.regels.map((z) => ({
                  sleutel: z.id,
                  cellen: [
                    <Link
                      key="id"
                      href={metPeildatum(`/meldingen/${encodeURIComponent(z.id)}`, peildatum) + AFGEROND_ANKER}
                    >
                      {z.zaaknummer}
                    </Link>,
                    <time key="gemeld" dateTime={z.meldingsdatum}>
                      {datum(z.meldingsdatum)}
                    </time>,
                    <time key="afgerond" dateTime={z.afgerondOp}>
                      {datum(z.afgerondOp)}
                    </time>,
                    z.wijze,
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
            </>
          )}
        </Lijstkaart>
      )}
    </div>
  );
}

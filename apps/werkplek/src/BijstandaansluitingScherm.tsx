import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { type Aansluiting, type Aantal, haalAansluiting } from './bff/bijstandsbetaling';
import { datum, maand, plusMaanden } from './opmaak';
import { Schermkop } from './Schermkop';
import './werkvoorraad.css';
import './betalingen.css';

// De aansluiting van bijzondere bijstand met het financiële systeem, per dag en over de maand (R-069 van inkomen, F4), voor de uitkeringsadministrateur. Alleen
// aantallen en totalen. Alles komt uit de API; dit scherm telt niets op.

const KOLOMMEN = [
  { kop: 'Dag', smal: 'vrij' },
  { kop: 'Vrijgegeven' },
  { kop: 'Aangenomen' },
  { kop: 'Uitgevoerd' },
  { kop: 'Teruggeboekt' },
] as const;

const aantal = (n: number) => `${n} ${n === 1 ? 'betaling' : 'betalingen'}`;

function Cel({ aantal: hoeveel, totaal }: Aantal) {
  if (hoeveel === 0) return 'geen';
  return (
    <span>
      {toonBedrag(totaal)}
      <span className="betalingen__uitleg">{aantal(hoeveel)}</span>
    </span>
  );
}

export function BijstandaansluitingScherm() {
  const [gevraagd, zetGevraagd] = useState<string>();
  const [stand, zetStand] = useState<Aansluiting | 'fout'>();

  useEffect(() => {
    let actief = true;
    haalAansluiting(gevraagd).then(
      (gevonden) => actief && zetStand(gevonden),
      () => actief && zetStand('fout'),
    );
    return () => {
      actief = false;
    };
  }, [gevraagd]);

  const gevonden = stand === 'fout' ? undefined : stand;
  // Tot het antwoord er is, staat de vorige maand er nog.
  const bezig =
    stand === undefined || (gevonden !== undefined && gevraagd !== undefined && gevraagd !== gevonden.maand);
  const naar = (maanden: number) => {
    if (!bezig && gevonden) zetGevraagd(plusMaanden(gevonden.maand, maanden));
  };

  return (
    <div className="werkvoorraad betalingen">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Aansluiting bijzondere bijstand" />
      </div>
      <div role="status">
        {bezig ? (
          <Paragraph>Aansluiting ophalen…</Paragraph>
        ) : (
          gevonden && <span className="uitvoeringsplatform-verborgen">De aansluiting van {maand(gevonden.maand)}</span>
        )}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De aansluiting kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {gevonden && (
        <>
          <div className="betalingen__maanden">
            <Button purpose="secondary" disabled={bezig} onClick={() => naar(-1)}>
              Vorige maand
            </Button>
            <Button
              purpose="secondary"
              disabled={bezig || gevonden.nogBezig}
              onClick={() => {
                if (!gevonden.nogBezig) naar(1);
              }}
            >
              Volgende maand
            </Button>
          </div>
          <Kaart variant="overzicht" titel={`Per dag in ${maand(gevonden.maand)}`}>
            {gevonden.nogBezig && <Paragraph>Deze maand loopt nog. De totalen veranderen dus nog.</Paragraph>}
            {gevonden.dagen.length === 0 ? (
              <Paragraph>In deze maand is er niets vrijgegeven, uitgevoerd of teruggeboekt.</Paragraph>
            ) : (
              <Tabel
                variant="overzicht"
                bijschrift={`Betalingen per dag in ${maand(gevonden.maand)}`}
                bijschriftVerborgen
                kolommen={KOLOMMEN}
                rijen={[
                  ...gevonden.dagen.map((dag) => ({ sleutel: dag.dag, naam: datum(dag.dag), ...dag })),
                  { sleutel: 'totaal', naam: <strong>Hele maand</strong>, ...gevonden.totaal },
                ].map(({ sleutel, naam, vrijgegeven, aangenomen, uitgevoerd, teruggeboekt }) => ({
                  sleutel,
                  cellen: [
                    naam,
                    <Cel key="vrijgegeven" {...vrijgegeven} />,
                    <Cel key="aangenomen" {...aangenomen} />,
                    <Cel key="uitgevoerd" {...uitgevoerd} />,
                    <Cel key="teruggeboekt" {...teruggeboekt} />,
                  ],
                }))}
              />
            )}
          </Kaart>
          {gevonden.totaal.vrijgegeven.aantal > 0 && (
            <Kaart variant="overzicht" titel="Waar het verschil zit">
              {gevonden.verschil.length === 0 ? (
                <Paragraph>Alles wat in {maand(gevonden.maand)} is vrijgegeven, is uitgevoerd.</Paragraph>
              ) : (
                <>
                  <Paragraph>
                    Vrijgegeven in {maand(gevonden.maand)}, en nu niet of niet meer uitgevoerd. Wat nog openstaat, vind
                    je bij Betalingen.
                  </Paragraph>
                  <Tabel
                    variant="overzicht"
                    bijschrift="Vrijgegeven betalingen die nu niet zijn uitgevoerd, per stand"
                    bijschriftVerborgen
                    kolommen={[{ kop: 'Stand nu', smal: 'vrij' }, { kop: 'Betalingen' }, { kop: 'Totaal' }]}
                    rijen={gevonden.verschil.map((v) => ({
                      sleutel: v.stand,
                      cellen: [v.stand, String(v.aantal), toonBedrag(v.totaal)],
                    }))}
                  />
                </>
              )}
            </Kaart>
          )}
          {gevonden.buitenHetSysteem.aantal > 0 && (
            <Kaart variant="overzicht" titel="Buiten het systeem betaald">
              <Paragraph>
                {aantal(gevonden.buitenHetSysteem.aantal)}, samen {toonBedrag(gevonden.buitenHetSysteem.totaal)}.
                Hiervan is er geen bewijs uit het financiële systeem. Ze tellen niet mee in de totalen hierboven.
              </Paragraph>
            </Kaart>
          )}
        </>
      )}
    </div>
  );
}

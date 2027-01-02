import { Button } from '@nl-design-system-candidate/button-react';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useRef, useState } from 'react';
import { BffFout, bezetTekst } from './bff';

// Later alsnog instemmen met berichten via het portaal (R-025 van wmo-aanvraag, R-037 van jeugd; Awb art. 2:8), tot het besluit is
// vastgesteld. De instemming is uitdrukkelijk: de tekst zegt wat er verandert, en pas de knop legt haar vast. Of het nog kan, beslist
// de API; staat het besluit intussen vast, dan zegt het blok dat het per post komt. Is de aanvraag intussen ingetrokken (R-048),
// dan komt er geen besluit.
// [Q] Een instemming intrekken kan nog niet; daarom staat dat er vooraf bij.

/** Waarom instemmen geen zin meer heeft, per reden van de API. */
const KAN_NIET_MEER: Record<string, string> = {
  'al vastgesteld': 'Dit kan niet meer. U krijgt het besluit op uw aanvraag per post.',
  ingetrokken: 'Dit kan niet meer. Uw aanvraag is ingetrokken.',
  // R-091 en R-092 van wmo-aanvraag.
  doorgestuurd: 'Dit kan niet meer. De gemeente heeft uw aanvraag doorgestuurd.',
  'zaak gesloten': 'Dit kan niet meer. De gemeente heeft uw zaak gesloten.',
};

type Melding = { kanNietMeer: string } | 'fout' | { bezet: string } | null;

export function AlsnogInstemmen({
  gevolg,
  stemIn,
  naAfloop,
}: {
  /** Voor welke berichten de instemming geldt. */
  gevolg: string;
  stemIn: () => Promise<void>;
  /** De instemming is vastgelegd, nu of eerder in een ander venster. */
  naAfloop: () => void;
}) {
  const [melding, zetMelding] = useState<Melding>(null);
  const [bezig, zetBezig] = useState(false);

  async function bevestigen() {
    zetBezig(true);
    zetMelding(null);
    try {
      await stemIn();
      naAfloop();
    } catch (fout) {
      const bezet = bezetTekst(fout, 'Uw keuze is niet opgeslagen', 'Uw aanvraag');
      if (bezet !== null) zetMelding({ bezet });
      else if (fout instanceof BffFout && fout.reden === 'al ingestemd') naAfloop();
      else {
        const kanNietMeer = fout instanceof BffFout && fout.reden ? KAN_NIET_MEER[fout.reden] : undefined;
        zetMelding(kanNietMeer === undefined ? 'fout' : { kanNietMeer });
      }
    } finally {
      zetBezig(false);
    }
  }

  return (
    <Kaart titel="Wilt u het besluit in dit portaal lezen?">
      {typeof melding === 'object' && melding !== null && 'kanNietMeer' in melding ? (
        <Mededeling soort="info" rol="alert">
          {melding.kanNietMeer}
        </Mededeling>
      ) : (
        <>
          <Paragraph>
            U krijgt het besluit nu per post. U kunt ervoor kiezen om berichten van de gemeente in dit portaal te
            krijgen (Awb, art. 2:8). {gevolg}
          </Paragraph>
          <Paragraph>U kunt deze keuze later niet zelf terugdraaien.</Paragraph>
          {melding === 'fout' && (
            <Mededeling soort="fout" rol="alert">
              Uw keuze kon niet worden opgeslagen. Probeer het opnieuw.
            </Mededeling>
          )}
          {typeof melding === 'object' && melding !== null && (
            <Mededeling soort="fout" rol="alert">
              {melding.bezet}
            </Mededeling>
          )}
          <Button purpose="secondary" disabled={bezig} onClick={() => void bevestigen()}>
            Ik wil berichten in dit portaal krijgen
          </Button>
        </>
      )}
    </Kaart>
  );
}

/** Na het instemmen: wat er veranderde. De knop is dan weg; de focus gaat hierheen. */
export function Ingestemd() {
  const blok = useRef<HTMLDivElement>(null);
  useEffect(() => blok.current?.focus(), []);
  return (
    <div ref={blok} tabIndex={-1}>
      <Mededeling soort="info" rol="status">
        Uw keuze is opgeslagen. U krijgt het besluit als bericht in dit portaal.
      </Mededeling>
    </div>
  );
}

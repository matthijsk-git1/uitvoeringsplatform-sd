import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useEffect, useState } from 'react';
import { BffFout, haalVoorkeur } from './bff';

// R-021 Het e-mailadres bij de eerste melding of aanvraag (AUD-046; ADR-0031, aanvulling 2026-12-25): gelijk aan de voorkeur
// onder Berichten, en voor alle domeinen. Het portaal vraagt er alleen om als de inwoner nog niets koos; de API bewaakt dat ook.

/** De reden van de API als het adres geen geldige vorm heeft (422). */
export const GEEN_GELDIG_ADRES = 'geen geldig e-mailadres';

export const EMAILADRES_ID = 'emailadres';

/**
 * Koos deze inwoner nog niets voor de mail? Ja als hij nog geen zaak heeft (404), of geen adres opgaf en zich ook niet afmeldde.
 * Lukt het ophalen niet, dan vraagt het portaal er niet om: de melding of aanvraag gaat voor.
 */
export function useVraagtOmEmailadres(): boolean {
  const [vraagt, zetVraagt] = useState(false);
  useEffect(() => {
    haalVoorkeur().then(
      ({ adres, wilKennisgeving }) => zetVraagt(adres === null && wilKennisgeving),
      (fout: unknown) => zetVraagt(fout instanceof BffFout && fout.status === 404),
    );
  }, []);
  return vraagt;
}

/** Het veld bij het vakje voor berichten: alleen tonen als dat is aangekruist, want zonder berichten komt er geen mail. */
export function EersteEmailadres({
  adres,
  onWijzig,
  ongeldig,
  uitgeschakeld = false,
}: {
  adres: string;
  onWijzig: (adres: string) => void;
  /** De API weigerde het adres. */
  ongeldig: boolean;
  uitgeschakeld?: boolean;
}) {
  return (
    <Veld
      id={EMAILADRES_ID}
      label="E-mailadres (niet verplicht)"
      uitleg="Wij mailen u als er een bericht voor u klaarstaat. Dat geldt voor al uw berichten van de gemeente in dit portaal. Proof of concept: gebruik alleen een verzonnen adres, zoals naam@example.org."
      fout={ongeldig ? 'Vul een geldig e-mailadres in, of laat het veld leeg.' : undefined}
    >
      {(koppeling) => (
        <input
          type="email"
          autoComplete="email"
          value={adres}
          disabled={uitgeschakeld}
          {...koppeling}
          onChange={(e) => onWijzig(e.target.value)}
        />
      )}
    </Veld>
  );
}

import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { type Kolom, Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type ReactNode, useState } from 'react';
import type { Vrijgave } from './bff/documentinhoud';
import { bezet, type Zaakwoord } from './documentweergave';
import { useFocusNa } from './focus-na';

// De lijst met documenten bij een zaak, met ophalen en vrijgeven (R-018, ADR-0030). De Wmo gebruikt haar bij een melding
// (`./DocumentenScherm.tsx`) en Jeugd bij een aanvraag (`./JeugddocumentenScherm.tsx`); de woorden, de kolommen en de route
// geeft het scherm mee.

/** Hoe het vrijgeven eindigde; het scherm zegt het en haalt zo nodig de lijst opnieuw. */
export interface Vrijgeefafloop<D> {
  onVrijgegeven: (document: D) => void;
  onAlVrijgegeven: (document: D) => void;
  onOnzeker: (document: D) => void;
  onNietGevonden: () => void;
  onFout: (tekst: string) => void;
}

export interface VrijgeeflijstProps<D extends { id: string }> extends Vrijgeefafloop<D> {
  documenten: readonly D[];
  /** De zin als er geen documenten zijn. */
  leeg: string;
  /** Hoe ophalen en vrijgeven werken, boven de tabel. */
  uitleg: string;
  bijschrift: string;
  /** Zonder de kolom met de knop; de eerste is de link naar het document. */
  kolommen: readonly Kolom[];
  /** Hoe het document heet, in de link en op de knop. */
  naam: (document: D) => string;
  adres: (document: D) => string;
  /** De cellen na de link. */
  cellen: (document: D) => ReactNode[];
  isVrijgegeven: (document: D) => boolean;
  /** Aan wie, zoals "de inwoner". */
  aanWie: string;
  /** Wat er na het vrijgeven gebeurt. */
  gevolg: string;
  zaakwoord: Zaakwoord;
  geefVrij: (document: D) => Promise<Vrijgave<D>>;
  /** Is er niemand om aan vrij te geven, dan staat er geen knop en geen kolom voor. */
  kanVrijgeven?: boolean;
}

/** Het ID van de link naar een document, voor de focus na een handeling. */
export const documentlinkId = (document: { id: string }): string => `document-${document.id}`;
const knopId = (document: { id: string }) => `vrijgeven-${document.id}`;

export function Vrijgeeflijst<D extends { id: string }>({
  documenten,
  leeg,
  uitleg,
  bijschrift,
  kolommen,
  naam,
  adres,
  cellen,
  isVrijgegeven,
  aanWie,
  gevolg,
  zaakwoord,
  geefVrij,
  kanVrijgeven = true,
  onVrijgegeven,
  onAlVrijgegeven,
  onOnzeker,
  onNietGevonden,
  onFout,
}: VrijgeeflijstProps<D>) {
  // Het document waarvoor de bevestiging open staat; vrijgeven kan niet terug, dus eerst bevestigen [P].
  const [bevestigen, zetBevestigen] = useState<D | null>(null);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  /** Sluit de bevestiging, met de focus terug op de knop van het document. */
  function sluit(document: D) {
    window.document.getElementById(knopId(document))?.focus();
    zetBevestigen(null);
  }

  /**
   * Na bevestigen gaat de bevestiging weg. De focus: naar de link van het document als de knop weg is of kan zijn
   * (vrijgegeven, al vrijgegeven, niet zeker), en terug naar de knop als opnieuw proberen kan (bezet, fout).
   */
  async function bevestigd(document: D) {
    zetBezig(true);
    try {
      const uitkomst = await geefVrij(document);
      zetBevestigen(null);
      if (uitkomst.soort === 'niet gevonden') {
        onNietGevonden();
        return;
      }
      const kanOpnieuw = uitkomst.soort === 'bezet' || uitkomst.soort === 'nog niet opgepakt';
      focusNa(kanOpnieuw ? knopId(document) : documentlinkId(document));
      if (uitkomst.soort === 'vrijgegeven') onVrijgegeven(uitkomst.document);
      else if (uitkomst.soort === 'al vrijgegeven') onAlVrijgegeven(document);
      else if (uitkomst.soort === 'onzeker') onOnzeker(document);
      else if (uitkomst.soort === 'nog niet opgepakt')
        onFout(`Het document is niet vrijgegeven. Pak de ${zaakwoord} eerst op.`);
      else onFout(bezet(zaakwoord, 'vrijgegeven', uitkomst.opnieuwNa));
    } catch {
      zetBevestigen(null);
      focusNa(knopId(document));
      onFout('Het document is niet vrijgegeven. Probeer het opnieuw.');
    } finally {
      zetBezig(false);
    }
  }

  return (
    <>
      {documenten.length === 0 ? (
        <Paragraph>{leeg}</Paragraph>
      ) : (
        <>
          <Paragraph>{uitleg}</Paragraph>
          <Tabel
            variant="overzicht"
            bijschrift={bijschrift}
            bijschriftVerborgen
            kolommen={kanVrijgeven ? [...kolommen, { kop: 'Vrijgeven', verborgen: true, smal: 'acties' }] : kolommen}
            rijen={documenten.map((d) => ({
              sleutel: d.id,
              cellen: [
                <Link key="link" id={documentlinkId(d)} href={adres(d)} download>
                  {naam(d)}
                </Link>,
                ...cellen(d),
                ...(kanVrijgeven
                  ? [
                      !isVrijgegeven(d) && (
                        <Button
                          key="knop"
                          id={knopId(d)}
                          purpose="secondary"
                          aria-label={`Vrijgeven: ${naam(d)}`}
                          disabled={bezig}
                          onClick={() => zetBevestigen(d)}
                        >
                          Vrijgeven
                        </Button>
                      ),
                    ]
                  : []),
              ],
            }))}
          />
        </>
      )}
      {bevestigen && (
        // Een andere vraag na een ander document: opnieuw, met de focus op de vraag.
        <Bevestiging
          key={bevestigen.id}
          kop={`Vrijgeven aan ${aanWie}`}
          niveau={3}
          ja="Ja, vrijgeven"
          bezig={bezig}
          onJa={() => void bevestigd(bevestigen)}
          onAnnuleren={() => sluit(bevestigen)}
        >
          Je geeft het document {`"${naam(bevestigen)}"`} vrij aan {aanWie}. {gevolg} Vrijgeven kan niet worden
          teruggedraaid.
        </Bevestiging>
      )}
    </>
  );
}

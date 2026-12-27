import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useState } from 'react';
import { type GeslotenDossier, zoekGeslotenDossier } from './bff/bijstandsdossier';
import { tijdstip } from './opmaak';
import './dossierzoeken.css';

// Een gesloten dossier terugvinden op zaaknummer (R-071 van inkomen): het staat in geen lijst met werk. Elke zoekopdracht geeft een auditregel, ook als er
// niets is. Er is geen inwoner of bedrag te zien, en geen verschil tussen "bestaat niet" en "niet van jou".

type Uitkomst =
  { soort: 'gevonden'; dossier: GeslotenDossier } | { soort: 'niets'; nummer: string } | { soort: 'fout' };

const VELD = 'dossier-zaaknummer';

export function BijstandDossierZoeken({
  children,
}: {
  /** Wat je met het gevonden dossier kunt; `zoekOpnieuw` haalt het nog eens op. */
  children: (dossier: GeslotenDossier, zoekOpnieuw: () => Promise<GeslotenDossier | undefined>) => ReactNode;
}) {
  const [nummer, zetNummer] = useState('');
  const [bezig, zetBezig] = useState(false);
  const [leeg, zetLeeg] = useState(false);
  const [uitkomst, zetUitkomst] = useState<Uitkomst>();

  async function zoek(gezocht: string): Promise<GeslotenDossier | undefined> {
    if (bezig) return undefined;
    zetBezig(true);
    const nieuw = await zoekGeslotenDossier(gezocht).then(
      (dossier): Uitkomst => (dossier ? { soort: 'gevonden', dossier } : { soort: 'niets', nummer: gezocht }),
      (): Uitkomst => ({ soort: 'fout' }),
    );
    zetUitkomst(nieuw);
    zetBezig(false);
    return nieuw.soort === 'gevonden' ? nieuw.dossier : undefined;
  }

  function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const gezocht = nummer.trim();
    zetLeeg(gezocht === '');
    if (gezocht === '') {
      zetUitkomst(undefined);
      document.getElementById(VELD)?.focus();
    } else {
      void zoek(gezocht);
    }
  }

  const gevonden = uitkomst?.soort === 'gevonden' ? uitkomst.dossier : undefined;
  return (
    <Kaart variant="overzicht" titel="Gesloten dossier zoeken">
      <div className="dossierzoeken">
        <form role="search" noValidate onSubmit={verstuur} aria-label="Gesloten dossier zoeken">
          <Veld
            id={VELD}
            label="Zaaknummer van het gesloten dossier"
            uitleg="Een gesloten dossier staat niet in de lijst. Bijvoorbeeld 2027-000007."
            fout={leeg ? 'Vul een zaaknummer in.' : undefined}
          >
            {(koppeling) => (
              <input
                {...koppeling}
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={nummer}
                onChange={(e) => zetNummer(e.target.value)}
              />
            )}
          </Veld>
          <Button type="submit" purpose="secondary" disabled={bezig}>
            Zoeken
          </Button>
        </form>
        <div role="status">
          {uitkomst?.soort === 'niets' && (
            <Paragraph>
              Er is voor jou geen gesloten dossier met nummer {uitkomst.nummer}. Een open dossier staat in de lijst.
            </Paragraph>
          )}
          {gevonden && (
            <Paragraph>
              Dossier {gevonden.zaaknummer} is gesloten op {tijdstip(gevonden.geslotenOp)}.
            </Paragraph>
          )}
        </div>
        {uitkomst?.soort === 'fout' && (
          <Mededeling soort="fout" rol="alert">
            Zoeken is niet gelukt. Probeer het opnieuw.
          </Mededeling>
        )}
        {gevonden && children(gevonden, () => zoek(gevonden.zaaknummer))}
      </div>
    </Kaart>
  );
}

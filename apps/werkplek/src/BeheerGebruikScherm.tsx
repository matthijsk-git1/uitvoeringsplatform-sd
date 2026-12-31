import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useCallback, useEffect, useId, useState } from 'react';
import { Schermkop } from './Schermkop';
import { BffFout } from './bff/basis';
import type { Teamrol } from './bff/beheer';
import { type Gebruiksoverzicht, haalGebruik, type Maandgebruik, zetTellen } from './bff/gebruik';
import {
  Foutmelding,
  type Handelprops,
  metHoofdletter,
  type Onderwerp,
  ROLWOORD,
  useBeheerhandeling,
} from './beheerhandeling';
import { useFocusNa } from './focus-na';
import { FORMULIERNAAM, REDENNAAM, SCHERMNAAM } from './gebruiksnamen';
import { maand as maandnaam } from './opmaak';
import './beheer-gebruik.css';

// Hoe vaak de schermen en formulieren van de werkplek worden gebruikt (`/beheer/inrichting/gebruik`; R-087, ADR-0054), met aan- en uitzetten. Alleen
// aantallen per maand voor de hele gemeente: nooit wie, welk team of welke zaak. Een scherm dat niemand opende, staat er met nul.

type Gegevens =
  { soort: 'laden' } | { soort: 'binnen'; overzicht: Gebruiksoverzicht } | { soort: 'geweigerd' } | { soort: 'fout' };

const GEEN_BEHEERDER = 'Alleen een beheerder kan het gebruik van de schermen bekijken.';
const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_BEHEERDER,
  fout: 'De aantallen konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};
const ONDERWERP: Onderwerp = {
  geenBeheerder: GEEN_BEHEERDER,
  nietGevonden: 'deze instelling',
  bezet: 'De instelling',
  intussenGewijzigd: 'Een collega was je voor. Op deze pagina staat nu wat er geldt.',
};

/** "consulent, teamleider en jeugdconsulent" */
const opsomming = new Intl.ListFormat('nl-NL', { type: 'conjunction' });

export function BeheerGebruikScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', overzicht: await haalGebruik() });
    } catch (fout) {
      zetGegevens({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' });
    }
  }, []);
  const { bevestiging, handel } = useBeheerhandeling(haal, ONDERWERP);
  useEffect(() => void haal(), [haal]);

  const waaromNiet = WAAROM_NIET[gegevens.soort];
  return (
    <>
      <Paragraph>
        <Link href="/beheer/inrichting">Terug naar de inrichting</Link>
      </Paragraph>
      <Schermkop titel="Gebruik van schermen" />
      <Paragraph>
        Hier zie je hoe vaak de schermen van de werkplek worden geopend, en bij welke formulieren mensen stoppen. Je
        ziet wat er gebeurt en niet waarom: vraag dat aan de mensen die ermee werken. Je ziet ook niet wie het was.
      </Paragraph>
      {bevestiging}
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {waaromNiet !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {waaromNiet}
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && (
        <>
          <Tellen overzicht={gegevens.overzicht} {...handel} />
          <Aantallen {...gegevens.overzicht} />
        </>
      )}
    </>
  );
}

/** Of er geteld wordt en bij wie, met de knop om dat te veranderen. */
function Tellen({ overzicht, bezig, fout, voerUit }: { overzicht: Gebruiksoverzicht } & Handelprops) {
  const { tellen, minstens, groepen } = overzicht;
  const id = useId();
  const knopId = `${id}-knop`;
  const focusNa = useFocusNa();
  const [vraag, zetVraag] = useState(false);
  const rollen = (genoeg: boolean) => groepen.filter((g) => g.genoeg === genoeg).map((g) => ROLWOORD[g.rol]);

  async function zet() {
    await voerUit(
      () => zetTellen(!tellen),
      tellen
        ? 'Het tellen staat uit. De aantallen zijn weg.'
        : 'Het tellen staat aan. De eerste aantallen staan hier zodra iemand een scherm opent.',
      { plek: id, vormfout: 'Probeer het opnieuw.' },
    );
    zetVraag(false);
  }

  return (
    <Kaart titel="Tellen">
      <Paragraph>
        <strong>{tellen ? 'Het tellen staat aan.' : 'Het tellen staat uit.'}</strong>{' '}
        {tellen
          ? 'Medewerkers lezen dat bij “Meer over dit doel”, bovenaan hun schermen.'
          : 'De werkplek houdt niets bij over het gebruik.'}
      </Paragraph>
      <Paragraph>
        Een rol telt alleen mee als minstens {minstens} medewerkers met die rol ooit inlogden.{' '}
        {rollen(true).length > 0
          ? `Genoeg medewerkers: ${opsomming.format(rollen(true))}.`
          : 'Nu heeft geen enkele rol genoeg medewerkers.'}{' '}
        {rollen(true).length > 0 && rollen(false).length > 0 && `Te weinig: ${opsomming.format(rollen(false))}.`}
      </Paragraph>
      <Foutmelding plek={id} fout={fout} />
      {vraag ? (
        <Bevestiging
          kop={tellen ? 'Het tellen uitzetten?' : 'Het tellen aanzetten?'}
          niveau={3}
          ja={tellen ? 'Ja, uitzetten' : 'Ja, aanzetten'}
          bezig={bezig}
          onJa={() => void zet()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(knopId);
          }}
        >
          {tellen
            ? 'Alle aantallen tot nu toe gaan weg. Dat is niet terug te draaien.'
            : 'Vertel het vooraf aan je medewerkers, en vraag de ondernemingsraad of instemming nodig is. De werkplek telt vanaf nu, per week en voor de hele gemeente. ' +
              'Aantallen ouder dan dertien maanden gaan weg.'}
        </Bevestiging>
      ) : (
        <Button id={knopId} purpose="secondary" disabled={bezig} onClick={bezig ? undefined : () => zetVraag(true)}>
          {tellen ? 'Tellen uitzetten' : 'Tellen aanzetten'}
        </Button>
      )}
    </Kaart>
  );
}

const eersteDag = (jaarMaand: string) => `${jaarMaand}-01`;

/** De aantallen van één maand, per rol; de laatste maand staat voor. */
function Aantallen({ tellen, maanden, groepen }: Gebruiksoverzicht) {
  const [gekozen, zetGekozen] = useState('');
  const [laatste, ...eerder] = maanden;
  if (laatste === undefined) return tellen && <Paragraph>Er is nog niets geteld.</Paragraph>;
  const huidig = eerder.find((m) => m.maand === gekozen) ?? laatste;
  return (
    <>
      <Veld
        id="gebruik-maand"
        label="Maand"
        uitleg="Een week telt bij de maand waarin haar donderdag valt. De maand van nu is nog niet compleet."
      >
        {(koppeling) => (
          <Keuzelijst
            koppeling={koppeling}
            leeg={maandnaam(eersteDag(laatste.maand))}
            opties={eerder.map((m) => ({ waarde: m.maand, label: maandnaam(eersteDag(m.maand)) }))}
            gekozen={gekozen}
            onKies={zetGekozen}
          />
        )}
      </Veld>
      {groepen
        // Zonder genoeg medewerkers telt een rol niet mee. Een eerdere maand kan nog wel aantallen hebben.
        .filter(({ rol, genoeg }) => genoeg || isGebruikt(huidig, rol))
        .map(({ rol }) => (
          <Rolkaart key={rol} rol={rol} gebruik={huidig} />
        ))}
    </>
  );
}

const isGebruikt = ({ schermen, formulieren }: Maandgebruik, rol: Teamrol) =>
  schermen.some((s) => s.rol === rol && s.geopend > 0) || formulieren.some((f) => f.rol === rol && f.begonnen > 0);

function Rolkaart({ rol, gebruik }: { rol: Teamrol; gebruik: Maandgebruik }) {
  const titel = metHoofdletter(ROLWOORD[rol]);
  const formulieren = gebruik.formulieren.filter((f) => f.rol === rol);
  return (
    <Kaart titel={titel}>
      <div className="beheer-gebruik__tabellen">
        <Tabel
          variant="overzicht"
          bijschrift={`Schermen van de ${ROLWOORD[rol]}`}
          kolommen={[{ kop: 'Scherm', smal: 'vrij' }, { kop: 'Keer geopend' }]}
          rijen={gebruik.schermen
            .filter((s) => s.rol === rol)
            .map(({ scherm, geopend }) => ({
              sleutel: scherm,
              cellen: [SCHERMNAAM[scherm] ?? scherm, aantal(geopend)],
            }))}
        />
        {formulieren.length > 0 && (
          <Tabel
            variant="overzicht"
            bijschrift={`Formulieren van de ${ROLWOORD[rol]}`}
            kolommen={[
              { kop: 'Formulier', smal: 'vrij' },
              { kop: 'Keer begonnen' },
              { kop: 'Niet opgeslagen' },
              { kop: 'Stopt het vaakst bij' },
              { kop: 'Opslaan lukt het vaakst niet door' },
            ]}
            rijen={formulieren.map((f) => ({
              sleutel: f.formulier,
              cellen: [
                FORMULIERNAAM[f.formulier] ?? f.formulier,
                aantal(f.begonnen),
                aantal(f.nietOpgeslagen),
                f.stoptBij === null ? '-' : metHoofdletter(f.stoptBij),
                f.tegengehoudenDoor === null
                  ? '-'
                  : (REDENNAAM[f.tegengehoudenDoor] ?? metHoofdletter(f.tegengehoudenDoor)),
              ],
            }))}
          />
        )}
      </div>
    </Kaart>
  );
}

const aantal = (n: number) => n.toLocaleString('nl-NL');

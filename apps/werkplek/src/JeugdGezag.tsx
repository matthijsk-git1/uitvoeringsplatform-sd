import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import { ANDERE_OUDER_UITKOMSTEN, BLOKKADEREDENEN, CONTACTMANIEREN, type Jeugdtaak, type Jeugdzaak } from './bff/jeugd';
import { blokkeer, hefBlokkadeOp, type Jeugdhandeling, legAndereOuderVast } from './bff/jeugdhandeling';
import { useFocusNa } from './focus-na';
import { type Veldfout, veldfoutBij, type Veldnaam, weigering } from './jeugdeisen';
import { datum, tijdstip } from './opmaak';

// Het gezag bij een aanvraag voor jeugdhulp, voor de jeugdconsulent (R-039 en R-040 van jeugd): wat de gezagsbron zei, wat
// er over de andere ouder is vastgelegd, en een blokkade voor de aanvrager. De API beslist en rekent; het scherm toont haar
// antwoord. De aanvrager ziet hier niets van (JG-I3 van het dreigingsmodel). Vastleggen kan als de aanvraag in behandeling is.

type Antwoord = NonNullable<Jeugdzaak['gezag']>['antwoord'];

const GEZAG: Record<Antwoord, string> = {
  'eenhoofdig ouderlijk gezag': 'Eén ouder heeft het gezag',
  'gezamenlijk ouderlijk gezag': 'Twee ouders hebben samen het gezag',
  'gezamenlijk gezag': 'Een ouder en iemand die geen ouder is, hebben samen het gezag',
  voogdij: 'Een voogd heeft het gezag',
  'niet te bepalen': 'Niet te bepalen',
  'tijdelijk geen gezag': 'Er is nu niemand met gezag',
};

const HOUDT_TEGEN: Record<NonNullable<Jeugdzaak['andereOuder']['houdtTegen']>, string> = {
  'andere ouder niet vastgelegd': 'Er is nog niets vastgelegd over de andere ouder.',
  'andere ouder niet bereikt': 'De andere ouder is niet bereikt. Geen antwoord is geen instemming.',
  'bezwaar van de andere ouder': 'De andere ouder heeft bezwaar.',
};

export const JEUGDTAAK: Record<Jeugdtaak, { naam: string; uitleg: string }> = {
  'andere ouder': {
    naam: 'Andere ouder',
    uitleg: 'De andere ouder met gezag heeft bezwaar of is niet bereikt. Leg vast wat er daarna uitkomt.',
  },
  'kind twaalf geworden': {
    naam: 'Kind twaalf geworden',
    uitleg:
      'De ouder kan de aanvraag niet meer in het portaal bekijken. De aanvraag gaat bij de gemeente gewoon door; bespreek haar met het kind en de ouder.',
  },
};

const hoofdletter = (tekst: string): string => tekst.charAt(0).toUpperCase() + tekst.slice(1);

export interface GezagProps {
  zaak: Jeugdzaak;
  /** De handeling is klaar, of niet zeker: het scherm zegt dit en haalt de aanvraag opnieuw op. */
  onAfloop: (bericht: { soort: 'info' | 'fout'; tekst: string }) => void;
}

/** Eén handeling tegelijk; een invoerfout en "bezet" laten het formulier open, met wat er mis is. */
function useHandeling(aanvraag: string, onAfloop: GezagProps['onAfloop']) {
  const [bezig, zetBezig] = useState(false);
  const [veldfout, zetVeldfout] = useState<Veldfout>();
  const [mededeling, zetMededeling] = useState('');
  const formulier = useRef<HTMLFormElement>(null);

  /** Geeft terug of het formulier dicht kan. */
  async function doe(
    werk: () => Promise<Jeugdhandeling<unknown>>,
    { gedaan, nietGedaan }: { gedaan: string; nietGedaan: string },
  ): Promise<boolean> {
    // De knop blijft bij aria-disabled te gebruiken; blokkeer ook een tweede klik.
    if (bezig) return false;
    zetBezig(true);
    zetVeldfout(undefined);
    zetMededeling('');
    const uitkomst = await werk().catch(() => undefined);
    zetBezig(false);
    if (uitkomst === undefined) {
      zetMededeling(`${nietGedaan}. Probeer het opnieuw.`);
      return false;
    }
    if (uitkomst.soort === 'gedaan') {
      onAfloop({ soort: 'info', tekst: gedaan });
      return true;
    }
    if (uitkomst.soort === 'ongeldig') {
      const fout = veldfoutBij(uitkomst.reden);
      zetVeldfout(fout);
      zetMededeling(fout ? `${nietGedaan}. Kijk bij het veld wat er mist.` : `${nietGedaan}: ${uitkomst.reden}.`);
      if (fout) formulier.current?.querySelector<HTMLElement>(`[data-veld="${fout.veld}"] input`)?.focus();
      return false;
    }
    const tekst = weigering(aanvraag, uitkomst, nietGedaan);
    if (uitkomst.soort === 'bezet') {
      zetMededeling(tekst);
      return false;
    }
    onAfloop({ soort: 'fout', tekst });
    return true;
  }

  const foutBij = (veld: Veldnaam) => (veldfout?.veld === veld ? veldfout.tekst : undefined);
  const melding: ReactNode = mededeling && (
    <Mededeling soort="fout" rol="alert">
      {mededeling}
    </Mededeling>
  );
  return { bezig, doe, foutBij, melding, formulier };
}

export function JeugdGezag({ zaak, onAfloop }: GezagProps) {
  const { nodig, houdtTegen, uitkomsten } = zaak.andereOuder;
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const KNOP = 'andere-ouder-vastleggen';
  return (
    <Kaart variant="overzicht" titel="Gezag">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Volgens de gezagsbron</dt>
        <dd>
          {zaak.gezag === null ? 'nog niet bekend' : `${GEZAG[zaak.gezag.antwoord]} (${tijdstip(zaak.gezag.op)})`}
        </dd>
        <dt>Andere ouder nodig voor het besluit</dt>
        <dd>{nodig ? 'ja' : 'nee'}</dd>
      </dl>
      {houdtTegen !== null && (
        <Paragraph>
          {HOUDT_TEGEN[houdtTegen]} Het besluit kan pas worden vastgesteld als is vastgelegd dat er geen bezwaar is
          gebleken.
        </Paragraph>
      )}
      {uitkomsten.length > 0 && (
        <ol className="zaak__verloop" aria-label="Vastgelegd over de andere ouder, de nieuwste eerst">
          {uitkomsten.map((u) => (
            <li key={u.vastgelegdOp}>
              <span>
                {hoofdletter(u.uitkomst)} ({u.manier})
              </span>
              <time dateTime={u.dag}>{datum(u.dag)}</time>
            </li>
          ))}
        </ol>
      )}
      {zaak.stand === 'in behandeling' && (nodig || uitkomsten.length > 0) && !open && (
        <Button id={KNOP} purpose="secondary" onClick={() => zetOpen(true)}>
          Uitkomst over de andere ouder vastleggen
        </Button>
      )}
      {open && (
        <AndereOuderFormulier
          zaak={zaak}
          onAfloop={(bericht) => {
            zetOpen(false);
            onAfloop(bericht);
          }}
          onAnnuleren={() => {
            zetOpen(false);
            focusNa(KNOP);
          }}
        />
      )}
    </Kaart>
  );
}

function AndereOuderFormulier({ zaak, onAfloop, onAnnuleren }: GezagProps & { onAnnuleren: () => void }) {
  const { bezig, doe, foutBij, melding, formulier } = useHandeling(zaak.id, onAfloop);
  const [uitkomst, zetUitkomst] = useState('');
  const [dag, zetDag] = useState('');
  const [manier, zetManier] = useState('');

  function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    void doe(() => legAndereOuderVast(zaak.id, { uitkomst, dag, manier }), {
      gedaan: 'De uitkomst over de andere ouder is vastgelegd.',
      nietGedaan: 'De uitkomst is niet vastgelegd',
    });
  }

  return (
    <form ref={formulier} noValidate onSubmit={verstuur} aria-label="Uitkomst over de andere ouder">
      <Paragraph>
        Een eerdere uitkomst blijft staan; de laatste telt. De ouder die aanvroeg ziet niet wat je hier vastlegt.
      </Paragraph>
      {melding}
      <div data-veld="uitkomst">
        <Keuzegroep<string>
          id="andere-ouder-uitkomst"
          legenda="Uitkomst"
          opties={ANDERE_OUDER_UITKOMSTEN.map((u) => ({ waarde: u, label: hoofdletter(u) }))}
          gekozen={uitkomst || undefined}
          fout={foutBij('uitkomst')}
          onKies={zetUitkomst}
        />
      </div>
      <div data-veld="dag">
        <Veld
          id="andere-ouder-dag"
          label="Dag van het contact"
          uitleg="Is de andere ouder niet bereikt: de dag van de laatste poging."
          fout={foutBij('dag')}
        >
          {(koppeling) => (
            <input
              type="date"
              className="uitvoeringsplatform-veld__kort"
              {...koppeling}
              value={dag}
              onChange={(e) => zetDag(e.target.value)}
            />
          )}
        </Veld>
      </div>
      <div data-veld="manier">
        <Keuzegroep<string>
          id="andere-ouder-manier"
          legenda="Hoe was het contact?"
          opties={CONTACTMANIEREN.map((m) => ({ waarde: m, label: hoofdletter(m) }))}
          gekozen={manier || undefined}
          fout={foutBij('manier')}
          onKies={zetManier}
        />
      </div>
      <Knoppen bezig={bezig} ja="Vastleggen" onAnnuleren={onAnnuleren} />
    </form>
  );
}

/** Een blokkade: de aanvrager mag in het portaal niets meer voor dit kind, wat de gezagsbron ook zegt (R-039). */
export function JeugdToegang({ zaak, onAfloop }: GezagProps) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const KNOP = 'toegang-aanvrager';
  const { blokkade } = zaak;

  const klaar: GezagProps['onAfloop'] = (bericht) => {
    zetOpen(false);
    onAfloop(bericht);
  };
  function annuleer() {
    zetOpen(false);
    focusNa(KNOP);
  }

  return (
    <Kaart variant="overzicht" titel="Toegang van de ouder">
      {blokkade === null ? (
        <Paragraph>Bij elke handeling van de ouder in het portaal beslist de gezagsbron.</Paragraph>
      ) : (
        <>
          <Paragraph>
            De ouder die aanvroeg is geblokkeerd en kan in het portaal niets meer voor dit kind, ook niet bij een andere
            aanvraag.
          </Paragraph>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Reden</dt>
            <dd>{hoofdletter(blokkade.reden)}</dd>
            <dt>Sinds</dt>
            <dd>{tijdstip(blokkade.sinds)}</dd>
          </dl>
        </>
      )}
      {zaak.stand === 'in behandeling' && !open && (
        <Button id={KNOP} purpose="secondary" onClick={() => zetOpen(true)}>
          {blokkade === null ? 'Ouder blokkeren' : 'Blokkade opheffen'}
        </Button>
      )}
      {open &&
        (blokkade === null ? (
          <BlokkadeFormulier zaak={zaak} onAfloop={klaar} onAnnuleren={annuleer} />
        ) : (
          <Opheffen zaak={zaak} onAfloop={klaar} onAnnuleren={annuleer} />
        ))}
    </Kaart>
  );
}

function BlokkadeFormulier({ zaak, onAfloop, onAnnuleren }: GezagProps & { onAnnuleren: () => void }) {
  const { bezig, doe, foutBij, melding, formulier } = useHandeling(zaak.id, onAfloop);
  const [reden, zetReden] = useState('');

  function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    void doe(() => blokkeer(zaak.id, reden), {
      gedaan: 'De ouder is geblokkeerd. Dat geldt vanaf het volgende verzoek in het portaal.',
      nietGedaan: 'De ouder is niet geblokkeerd',
    });
  }

  return (
    <form ref={formulier} noValidate onSubmit={verstuur} aria-label="Ouder blokkeren">
      <Paragraph>
        De ouder kan daarna in het portaal niets meer voor dit kind, en leest niet waarom. De reden is alleen voor de
        gemeente.
      </Paragraph>
      {melding}
      <div data-veld="reden">
        <Keuzegroep<string>
          id="blokkade-reden"
          legenda="Reden"
          opties={BLOKKADEREDENEN.map((r) => ({ waarde: r, label: hoofdletter(r) }))}
          gekozen={reden || undefined}
          fout={foutBij('reden')}
          onKies={zetReden}
        />
      </div>
      <Knoppen bezig={bezig} ja="Blokkeren" onAnnuleren={onAnnuleren} />
    </form>
  );
}

function Opheffen({ zaak, onAfloop, onAnnuleren }: GezagProps & { onAnnuleren: () => void }) {
  const { bezig, doe, melding } = useHandeling(zaak.id, onAfloop);
  return (
    <>
      {melding}
      <Bevestiging
        kop="Blokkade opheffen"
        niveau={3}
        ja="Ja, opheffen"
        bezig={bezig}
        onJa={() =>
          void doe(() => hefBlokkadeOp(zaak.id), {
            gedaan: 'De blokkade is opgeheven. De gezagsbron beslist weer.',
            nietGedaan: 'De blokkade is niet opgeheven',
          })
        }
        onAnnuleren={onAnnuleren}
      >
        Daarna beslist de gezagsbron weer of de ouder in het portaal iets voor dit kind kan.
      </Bevestiging>
    </>
  );
}

const Knoppen = ({ bezig, ja, onAnnuleren }: { bezig: boolean; ja: string; onAnnuleren: () => void }) => (
  <div className="uitvoeringsplatform-verslag__knoppen">
    <Button type="submit" purpose="primary" disabled={bezig}>
      {ja}
    </Button>
    <Button type="button" purpose="secondary" disabled={bezig} onClick={() => !bezig && onAnnuleren()}>
      Annuleren
    </Button>
  </div>
);

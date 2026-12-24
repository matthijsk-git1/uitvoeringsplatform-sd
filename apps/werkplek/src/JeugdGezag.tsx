import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import { ANDERE_OUDER_UITKOMSTEN, BLOKKADEREDENEN, CONTACTMANIEREN, type Jeugdzaak } from './bff/jeugd';
import { blokkeer, hefBlokkadeOp, legAndereOuderVast } from './bff/jeugdhandeling';
import { useFocusNa } from './focus-na';
import { type Handelprops, hoofdletter, Knoppen, useHandeling } from './Jeugdhandeling';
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

/** Wat de gezagsbron zei en wat er over de andere ouder is vastgelegd; alleen lezen, ook voor de jeugdbesluitvormer. */
export function Gezagsgegevens({ zaak }: { zaak: Pick<Jeugdzaak, 'gezag' | 'andereOuder'> }) {
  const { nodig, houdtTegen, uitkomsten } = zaak.andereOuder;
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Volgens de gezagsbron</dt>
        <dd>
          {zaak.gezag === null ? 'nog niet bekend' : `${GEZAG[zaak.gezag.antwoord]} (${tijdstip(zaak.gezag.op)})`}
        </dd>
        <dt>Andere ouder nodig voor het besluit</dt>
        <dd>{nodig ? 'ja' : 'nee'}</dd>
      </dl>
      {zaak.gezag?.inOnderzoek && (
        <Paragraph>
          Dit gezag is volgens de bron in onderzoek. Zolang dat zo is, kan de ouder in het portaal niets voor dit kind,
          en kan het besluit niet worden vastgesteld.
        </Paragraph>
      )}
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
    </>
  );
}

// De knop verdwijnt als het formulier opengaat; de focus gaat mee (WCAG 2.4.3). Opheffen is een bevestiging, die dat zelf doet.
const ANDERE_OUDER_FORMULIER = 'andere-ouder-formulier';
const BLOKKADEFORMULIER = 'blokkade-formulier';

export function JeugdGezag({ zaak, onAfloop }: Handelprops) {
  const { nodig, uitkomsten } = zaak.andereOuder;
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const KNOP = 'andere-ouder-vastleggen';
  return (
    <Kaart variant="overzicht" titel="Gezag">
      <Gezagsgegevens zaak={zaak} />
      {zaak.stand === 'in behandeling' && (nodig || uitkomsten.length > 0) && !open && (
        <Button
          id={KNOP}
          purpose="secondary"
          onClick={() => {
            zetOpen(true);
            focusNa(ANDERE_OUDER_FORMULIER);
          }}
        >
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

function AndereOuderFormulier({ zaak, onAfloop, onAnnuleren }: Handelprops & { onAnnuleren: () => void }) {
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
    <form
      id={ANDERE_OUDER_FORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={verstuur}
      aria-label="Uitkomst over de andere ouder"
    >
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
export function JeugdToegang({ zaak, onAfloop }: Handelprops) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const KNOP = 'toegang-aanvrager';
  const { blokkade } = zaak;

  const klaar: Handelprops['onAfloop'] = (bericht) => {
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
      {/* Een blokkade geldt voor het kind, ook bij een andere aanvraag; ze mag dus ook als dit dossier dicht is (R-046). */}
      {(zaak.stand === 'in behandeling' || zaak.stand === 'gesloten') && !open && (
        <Button
          id={KNOP}
          purpose="secondary"
          onClick={() => {
            zetOpen(true);
            focusNa(BLOKKADEFORMULIER);
          }}
        >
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

function BlokkadeFormulier({ zaak, onAfloop, onAnnuleren }: Handelprops & { onAnnuleren: () => void }) {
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
    <form
      id={BLOKKADEFORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={verstuur}
      aria-label="Ouder blokkeren"
    >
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

function Opheffen({ zaak, onAfloop, onAnnuleren }: Handelprops & { onAnnuleren: () => void }) {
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

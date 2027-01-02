import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { JeugdZaakkop } from './Zaakkop';
import { BffFout } from './bff/basis';
import {
  geefJeugddocumentVrij,
  haalJeugddocumenten,
  type Jeugddocument,
  type Jeugddocumenten,
  jeugddocumentAdres,
  JEUGDDOCUMENTSOORTEN,
  voegJeugddocumentToe,
} from './bff/jeugddocumenten';
import { bestandInWoorden, bezet, dagVan, foutInBestand, onzeker } from './documentweergave';
import { useFocusNa } from './focus-na';
import { documentlinkId, Vrijgeeflijst } from './Vrijgeeflijst';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import { telt } from './gebruik';

// De documenten bij een aanvraag voor jeugdhulp (R-042 van jeugd, ADR-0030): de lijst, ophalen, toevoegen en vrijgeven aan de
// ouder die aanvroeg. De lijst en het vrijgeven zijn die van de Wmo (`./Vrijgeeflijst.tsx`). Een document heeft alleen een
// soort; daarom telt het scherm ze, zodat twee stukken van dezelfde soort uit elkaar te houden zijn.

type Stand =
  { soort: 'laden' } | ({ soort: 'gevonden' } & Jeugddocumenten) | { soort: 'niet gevonden' } | { soort: 'fout' };

const hoofdletter = (tekst: string): string => tekst.charAt(0).toUpperCase() + tekst.slice(1);

const TOEVOEGKNOP = 'jeugddocument-toevoegen';
const NIET_TOEGEVOEGD = 'Het document is niet toegevoegd';

export function JeugddocumentenScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bevestiging, zetBevestiging] = useState('');
  const [fout, zetFout] = useState('');

  const laad = useCallback(async () => {
    try {
      const gevonden = await haalJeugddocumenten(id);
      zetStand(gevonden ? { soort: 'gevonden', ...gevonden } : { soort: 'niet gevonden' });
    } catch {
      zetStand({ soort: 'fout' });
    }
  }, [id]);

  useEffect(() => {
    void laad();
  }, [laad]);

  function meld({ bevestiging: tekst = '', fout: fouttekst = '' }: { bevestiging?: string; fout?: string }) {
    zetBevestiging(tekst);
    zetFout(fouttekst);
  }
  function nietGevonden() {
    meld({});
    zetStand({ soort: 'niet gevonden' });
  }

  const documenten = stand.soort === 'gevonden' ? stand.documenten : [];
  const zetDocumenten = (nieuw: Jeugddocument[]) =>
    zetStand((huidig) => (huidig.soort === 'gevonden' ? { ...huidig, documenten: nieuw } : huidig));
  // Na een verwijzing van een arts is er geen ouder die aanvroeg, en niets in het portaal (R-111).
  const vanEenOuder = stand.soort === 'gevonden' && stand.zaakkop.aanvrager !== null;
  const naam = (d: Jeugddocument) => `${documenten.findIndex((x) => x.id === d.id) + 1}. ${hoofdletter(d.soort)}`;

  return (
    <>
      <JeugdZaakkop
        id={id}
        deel="Documenten"
        geenToegang={stand.soort === 'niet gevonden'}
        zaak={stand.soort === 'gevonden' ? stand : undefined}
      />
      <div role="status">{bevestiging && <Mededeling soort="info">{bevestiging}</Mededeling>}</div>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze aanvraag is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De documenten konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <>
          <Kaart titel="Documenten">
            <Vrijgeeflijst
              documenten={documenten}
              leeg="Er zijn nog geen documenten bij deze aanvraag."
              uitleg={`Een document opent niet in de werkplek: de browser slaat het op. ${
                vanEenOuder
                  ? 'De ouder ziet een document pas als je het vrijgeeft.'
                  : 'Na een verwijzing zien de ouders niets in het portaal, ook geen documenten.'
              }`}
              kanVrijgeven={vanEenOuder}
              bijschrift={`Documenten bij aanvraag ${stand.zaaknummer}`}
              kolommen={[
                { kop: 'Document', smal: 'vrij' },
                { kop: 'Toegevoegd op' },
                { kop: 'Bestand' },
                ...(vanEenOuder ? [{ kop: 'Ziet de ouder het?' }] : []),
              ]}
              naam={naam}
              adres={(d) => jeugddocumentAdres(id, d.id)}
              cellen={(d) => [
                dagVan(d.toegevoegdOp),
                bestandInWoorden(d),
                ...(vanEenOuder ? [d.vrijgegevenOp === null ? 'nee' : `ja, sinds ${dagVan(d.vrijgegevenOp)}`] : []),
              ]}
              isVrijgegeven={(d) => d.vrijgegevenOp !== null}
              aanWie="de ouder"
              gevolg="De ouder die aanvroeg ziet het daarna bij de aanvraag in het portaal, zolang die voor dit kind mag handelen."
              zaakwoord="aanvraag"
              geefVrij={(d) => geefJeugddocumentVrij(id, d.id)}
              onVrijgegeven={(d) => {
                zetDocumenten(documenten.map((x) => (x.id === d.id ? d : x)));
                meld({ bevestiging: `Het document "${naam(d)}" is vrijgegeven aan de ouder.` });
              }}
              onAlVrijgegeven={(d) => {
                meld({ bevestiging: `Het document "${naam(d)}" was al vrijgegeven aan de ouder.` });
                void laad();
              }}
              onOnzeker={(d) => {
                meld({ fout: onzeker(`het document "${naam(d)}" is vrijgegeven`) });
                void laad();
              }}
              onNietGevonden={nietGevonden}
              onFout={(tekst) => meld({ fout: tekst })}
            />
          </Kaart>
          <Toevoegen
            id={id}
            onToegevoegd={(d) => {
              zetDocumenten([...documenten, d]);
              meld({
                bevestiging: `Het document is toegevoegd.${vanEenOuder ? ' De ouder ziet het pas als je het vrijgeeft.' : ''}`,
              });
            }}
            onOnzeker={() => {
              meld({ fout: onzeker('het document is toegevoegd') });
              void laad();
            }}
            onNietGevonden={nietGevonden}
            onFout={(tekst) => meld({ fout: tekst })}
          />
        </>
      )}
    </>
  );
}

type Fouten = { bestand?: string; soort?: string };

/** Het veld bij de reden van een 422; een reden die hier niet staat, wordt een algemene zin. */
const EISEN: Readonly<Record<string, Fouten>> = {
  'soort ontbreekt': { soort: 'Kies de soort.' },
  'onbekende soort': { soort: 'Kies een soort uit de lijst.' },
  'het document is leeg': { bestand: 'Het bestand is leeg.' },
  'het document is groter dan 5 MB': { bestand: 'Het bestand is groter dan 5 MB.' },
  'alleen PDF, JPEG of PNG': { bestand: 'De inhoud van dit bestand is geen PDF, JPEG of PNG.' },
};

function Toevoegen({
  id,
  onToegevoegd,
  onOnzeker,
  onNietGevonden,
  onFout,
}: {
  id: string;
  onToegevoegd: (document: Jeugddocument) => void;
  onOnzeker: () => void;
  onNietGevonden: () => void;
  onFout: (tekst: string) => void;
}) {
  const [soort, zetSoort] = useState('');
  const [metBestand, zetMetBestand] = useState(false);
  useWaarschuwBijVertrek(metBestand);
  const [fouten, zetFouten] = useState<Fouten>({});
  const [bezig, zetBezig] = useState(false);
  const bestandsveld = useRef<HTMLInputElement>(null);
  const formulier = useRef<HTMLFormElement>(null);
  const focusNa = useFocusNa();

  /** Toont de fouten en zet de focus op het eerste veld met een fout. */
  function weiger(nieuw: Fouten) {
    zetFouten(nieuw);
    const eerste = nieuw.bestand === undefined ? 'soort' : 'bestand';
    formulier.current?.querySelector<HTMLElement>(`[data-veld="${eerste}"] input`)?.focus();
    onFout(`${NIET_TOEGEVOEGD}. Bekijk wat er bij de velden staat.`);
  }

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    const bestand = bestandsveld.current?.files?.[0];
    const bestandsfout = foutInBestand(bestand);
    if (bestand === undefined || bestandsfout !== undefined || soort === '') {
      weiger({
        ...(bestandsfout === undefined ? {} : { bestand: bestandsfout }),
        ...(soort === '' ? { soort: 'Kies de soort.' } : {}),
      });
      return;
    }
    zetFouten({});
    zetBezig(true);
    try {
      const uitkomst = await voegJeugddocumentToe(id, { soort, inhoud: new Uint8Array(await bestand.arrayBuffer()) });
      if (uitkomst.soort === 'toegevoegd') {
        zetSoort('');
        if (bestandsveld.current) bestandsveld.current.value = '';
        zetMetBestand(false);
        focusNa(documentlinkId(uitkomst.document));
        onToegevoegd(uitkomst.document);
      } else if (uitkomst.soort === 'niet gevonden') onNietGevonden();
      else if (uitkomst.soort === 'te groot') {
        weiger({ bestand: 'Het bestand is te groot om te versturen: hoogstens 5 MB.' });
      } else if (uitkomst.soort === 'ongeldig' && Object.hasOwn(EISEN, uitkomst.reden)) {
        weiger(EISEN[uitkomst.reden] ?? {});
      } else {
        focusNa(TOEVOEGKNOP);
        if (uitkomst.soort === 'onzeker') onOnzeker();
        else if (uitkomst.soort === 'bezet') onFout(bezet('aanvraag', 'toegevoegd', uitkomst.opnieuwNa));
        else onFout(`${NIET_TOEGEVOEGD}: het voldoet niet aan de eisen.`);
      }
    } catch (reden) {
      focusNa(TOEVOEGKNOP);
      // Een aanvraag die net is toegewezen of herverdeeld, moet eerst worden opgepakt (409).
      const nietOpgepakt = reden instanceof BffFout && reden.status === 409;
      onFout(`${NIET_TOEGEVOEGD}. ${nietOpgepakt ? 'Pak de aanvraag eerst op.' : 'Probeer het opnieuw.'}`);
    } finally {
      zetBezig(false);
    }
  }

  return (
    <Kaart titel="Document toevoegen">
      <form {...telt('jeugddocument')} ref={formulier} noValidate onSubmit={(e) => void verstuur(e)}>
        <div data-veld="bestand">
          <Veld
            id="jeugddocument-bestand"
            label="Bestand"
            uitleg="Alleen wat je voor de beoordeling nodig hebt. PDF, JPEG of PNG, hoogstens 5 MB. Proof of concept: gebruik alleen verzonnen gegevens."
            fout={fouten.bestand}
          >
            {(koppeling) => (
              <input
                ref={bestandsveld}
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                onChange={(e) => zetMetBestand((e.target.files?.length ?? 0) > 0)}
                {...koppeling}
              />
            )}
          </Veld>
        </div>
        <div data-veld="soort">
          <Keuzegroep<string>
            id="jeugddocument-soort"
            legenda="Soort"
            opties={JEUGDDOCUMENTSOORTEN.map((s) => ({ waarde: s, label: hoofdletter(s) }))}
            gekozen={soort || undefined}
            fout={fouten.soort}
            onKies={zetSoort}
          />
        </div>
        <Button id={TOEVOEGKNOP} type="submit" purpose="primary" disabled={bezig}>
          {bezig ? 'Bezig met toevoegen…' : 'Document toevoegen'}
        </Button>
      </form>
    </Kaart>
  );
}

import { Button } from '@nl-design-system-candidate/button-react';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useRef, useState } from 'react';
import { Aanvulvraag } from './Aanvulvraag';
import { Besluittekst } from './Besluittekst';
import { Bevestiging } from './BevestigingScherm';
import {
  type Bericht,
  type BerichtInDeLijst,
  BffFout,
  haalBericht,
  haalBerichten,
  haalVoorkeur,
  stelVoorkeurIn,
  type VoorkeurVanDeApi,
  type WmoBericht,
} from './bff';
import { BIJSTANDSBERICHT, BijstandsberichtInhoud } from './BijstandsberichtInhoud';
import { Eindebevestiging } from './Eindebevestiging';
import { Intrekkingsbevestiging } from './Intrekkingsbevestiging';
import { JEUGDBERICHT, JeugdberichtInhoud } from './JeugdberichtInhoud';
import { dagVan, datum } from './opmaak';
import { Reactievraag } from './Reactievraag';
import { Schermkop } from './Schermkop';

// Berichten van de gemeente (R-021, ADR-0031): alleen voor wie instemde met berichten via het portaal
// (Awb art. 2:8). Een bericht geldt als verzonden zodra het hier staat (art. 2:19 onder b). Binnen 48 uur
// komt een e-mail dat er een bericht klaarstaat, op het adres dat de inwoner hier opgeeft, tenzij hij zich
// afmeldt (art. 2:10 lid 1). Na een herstel uit een back-up vraagt een bericht de inwoner de keuze voor e-mail
// opnieuw in te stellen; tot dan komt er geen e-mail (KG9; ADR-0031, aanvulling 2026-11-14). Bij elke verstrekte versie
// van het verslag een bericht dat ernaar verwijst; het verslag zelf staat bij de melding, alleen de laatste versie
// (R-014, R-021; ADR-0031, aanvulling 2026-12-06). De berichten van Jeugd en Inkomen staan in dezelfde lijst (ADR-0031, aanvulling 2026-12-22).

/** In de lijst. */
const TITEL: Record<WmoBericht['soort'], string> = {
  ontvangstbevestiging: 'Ontvangstbevestiging',
  'voorkeur opnieuw instellen': 'Uw keuze voor e-mail',
  verslag: 'Verslag van het onderzoek',
  'ontvangstbevestiging aanvraag': 'Ontvangstbevestiging van uw aanvraag',
  beschikking: 'Besluit op uw aanvraag',
  'aanvraag ingetrokken': 'Bevestiging: uw aanvraag is ingetrokken',
  'reactie gevraagd': 'Vraag om uw reactie',
  'aanvulling gevraagd': 'Vraag om uw aanvraag aan te vullen',
  doorgestuurd: 'Uw zaak is doorgestuurd',
  'zaak gesloten': 'Uw zaak is gesloten',
};
function titelInDeLijst(b: BerichtInDeLijst): string {
  if (b.domein === 'jeugd') return JEUGDBERICHT[b.soort].inDeLijst;
  if (b.domein === 'inkomen') return BIJSTANDSBERICHT[b.soort].inDeLijst;
  return TITEL[b.soort];
}
/** Als kop van het bericht: met spaties, zodat het op een smal scherm kan afbreken. */
function kopVan(bericht: Bericht): string {
  if (bericht.domein === 'jeugd') return JEUGDBERICHT[bericht.soort].kop;
  if (bericht.domein === 'inkomen') return BIJSTANDSBERICHT[bericht.soort].kop;
  switch (bericht.soort) {
    case 'ontvangstbevestiging':
      return 'Uw melding is ontvangen';
    case 'voorkeur opnieuw instellen':
      return 'Stel uw keuze voor e-mail opnieuw in';
    case 'verslag':
      return bericht.inhoud.versie === 1
        ? 'Het verslag van het onderzoek staat klaar'
        : 'Er is een nieuwe versie van het verslag';
    case 'ontvangstbevestiging aanvraag':
      return 'Uw aanvraag is ontvangen';
    case 'beschikking':
      return 'Besluit op uw aanvraag';
    case 'aanvraag ingetrokken':
      return 'Uw aanvraag is ingetrokken';
    case 'reactie gevraagd':
      return 'U kunt reageren voordat wij beslissen';
    case 'aanvulling gevraagd':
      return 'Wij hebben nog iets van u nodig';
    case 'doorgestuurd':
      return `Uw ${bericht.inhoud.betreft} is doorgestuurd`;
    case 'zaak gesloten':
      return 'Uw zaak is gesloten';
  }
}

export function BerichtenScherm() {
  const [berichten, zetBerichten] = useState<BerichtInDeLijst[] | 'laden' | 'fout'>('laden');

  useEffect(() => {
    haalBerichten().then(zetBerichten, () => zetBerichten('fout'));
  }, []);

  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
      </Paragraph>
      <Schermkop titel="Berichten van de gemeente" />
      {berichten === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {berichten === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De berichten konden niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {Array.isArray(berichten) && berichten.length === 0 && <Paragraph>Er zijn nog geen berichten.</Paragraph>}
      {Array.isArray(berichten) && berichten.length > 0 && (
        <ul className="uitvoeringsplatform-linklijst">
          {berichten.map((b) => (
            <li key={b.id}>
              <Link href={`/berichten/${encodeURIComponent(b.id)}`}>
                {titelInDeLijst(b)} van {dagVan(b.toegankelijkOp)}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Kennisgeving />
    </>
  );
}

function Kennisgeving() {
  const [voorkeur, zetVoorkeur] = useState<VoorkeurVanDeApi | 'laden' | 'geen zaak' | 'fout'>('laden');
  const [adres, zetAdres] = useState('');
  const [wil, zetWil] = useState(true);
  const [melding, zetMelding] = useState<'opgeslagen' | 'adres' | 'fout' | null>(null);
  const veld = useRef<HTMLInputElement>(null);

  useEffect(() => {
    haalVoorkeur().then(
      (v) => {
        zetVoorkeur(v);
        zetAdres(v.adres ?? '');
        zetWil(v.wilKennisgeving);
      },
      (fout: unknown) => zetVoorkeur(fout instanceof BffFout && fout.status === 404 ? 'geen zaak' : 'fout'),
    );
  }, []);

  async function opslaan() {
    try {
      zetVoorkeur(await stelVoorkeurIn({ adres: adres.trim() === '' ? null : adres.trim(), wilKennisgeving: wil }));
      zetMelding('opgeslagen');
    } catch (fout) {
      if (fout instanceof BffFout && fout.status === 422) {
        zetMelding('adres');
        veld.current?.focus();
      } else {
        zetMelding('fout');
      }
    }
  }

  if (voorkeur === 'laden') return null;
  // Zonder zaak bewaart de gemeente geen adres: dat komt er bij de eerste melding of aanvraag (ADR-0031, aanvulling 2026-12-25).
  if (voorkeur === 'geen zaak') {
    return (
      <Kaart titel="E-mail als er een bericht klaarstaat" id="kennisgeving">
        <Paragraph>
          U heeft nog geen melding of aanvraag bij de gemeente. Bij uw eerste melding of aanvraag vragen wij uw
          e-mailadres. Daarna kunt u het hier wijzigen.
        </Paragraph>
      </Kaart>
    );
  }
  return (
    <Kaart titel="E-mail als er een bericht klaarstaat" id="kennisgeving">
      {voorkeur === 'fout' ? (
        <Mededeling soort="fout" rol="alert">
          Uw voorkeur kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      ) : (
        <>
          {voorkeur.opnieuwInstellen && (
            <Mededeling soort="info">
              <p>
                <strong>Uw keuze voor e-mail is misschien niet meer juist.</strong> We hebben een back-up teruggezet.
                Kijk uw keuze hieronder na en kies Opslaan. Tot u dat doet, sturen we u geen e-mail als er een nieuw
                bericht voor u klaarstaat.
              </p>
            </Mededeling>
          )}
          <Paragraph>
            Staat er een nieuw bericht voor u klaar, dan krijgt u binnen 48 uur een e-mail. In die e-mail staat niets
            over uw zaak.
          </Paragraph>
          <div className="uitvoeringsplatform-veld">
            <label htmlFor="adres">Uw e-mailadres</label>
            <p id="adres-uitleg" className="uitvoeringsplatform-veld__uitleg">
              Proof of concept: gebruik alleen een verzonnen adres, zoals naam@example.org.
            </p>
            {melding === 'adres' && (
              <p id="adres-fout" className="uitvoeringsplatform-veld__fout">
                Vul een geldig e-mailadres in, of vink de e-mail uit.
              </p>
            )}
            <input
              ref={veld}
              id="adres"
              type="email"
              autoComplete="email"
              value={adres}
              aria-describedby={melding === 'adres' ? 'adres-uitleg adres-fout' : 'adres-uitleg'}
              aria-invalid={melding === 'adres' ? true : undefined}
              onChange={(e) => zetAdres(e.target.value)}
            />
          </div>
          <div className="uitvoeringsplatform-veld">
            <label>
              <input type="checkbox" checked={wil} onChange={(e) => zetWil(e.target.checked)} /> Ik wil een e-mail als
              er een bericht klaarstaat
            </label>
          </div>
          {melding === 'fout' && (
            <Mededeling soort="fout" rol="alert">
              Uw voorkeur kon niet worden opgeslagen. Probeer het opnieuw.
            </Mededeling>
          )}
          {melding === 'opgeslagen' && (
            <Mededeling soort="info" rol="status">
              Uw voorkeur is opgeslagen.
            </Mededeling>
          )}
          <Button purpose="secondary" onClick={() => void opslaan()}>
            Opslaan
          </Button>
        </>
      )}
    </Kaart>
  );
}

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; bericht: Bericht } | { soort: 'niet gevonden' } | { soort: 'fout' };

export function BerichtScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const kop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    haalBericht(id).then(
      (bericht) => zetStand(bericht ? { soort: 'gevonden', bericht } : { soort: 'niet gevonden' }),
      () => zetStand({ soort: 'fout' }),
    );
  }, [id]);
  useEffect(() => {
    if (stand.soort !== 'laden') kop.current?.focus();
  }, [stand.soort]);

  return (
    <>
      <Paragraph>
        <Link href="/berichten">Terug naar de berichten</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <div ref={kop} tabIndex={-1}>
          <Schermkop titel="Bericht niet gevonden" />
          <Mededeling soort="fout" rol="alert">
            Dit bericht kunt u niet bekijken.
          </Mededeling>
        </div>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het bericht kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <>
          <div ref={kop} tabIndex={-1}>
            <Schermkop titel={kopVan(stand.bericht)} />
          </div>
          <Paragraph>Ontvangen op {dagVan(stand.bericht.toegankelijkOp)}.</Paragraph>
          {stand.bericht.domein === 'jeugd' && <JeugdberichtInhoud bericht={stand.bericht} />}
          {stand.bericht.domein === 'inkomen' && <BijstandsberichtInhoud bericht={stand.bericht} />}
          {stand.bericht.domein === 'wmo' && <Inhoud bericht={stand.bericht} />}
        </>
      )}
    </>
  );
}

function Inhoud({ bericht }: { bericht: WmoBericht }) {
  switch (bericht.soort) {
    case 'ontvangstbevestiging':
      return (
        <>
          <Bevestiging bevestiging={bericht.inhoud} />
          <Paragraph>
            <Link href={`/meldingen/${encodeURIComponent(bericht.melding)}`}>Bekijk uw melding</Link>
          </Paragraph>
        </>
      );
    case 'voorkeur opnieuw instellen':
      return (
        <>
          <Paragraph>{bericht.inhoud.tekst}</Paragraph>
          <Paragraph>
            <Link href="/berichten#kennisgeving">Naar uw keuze voor e-mail</Link>
          </Paragraph>
        </>
      );
    case 'verslag':
      // Het bericht blijft zoals het toegankelijk werd (Awb 2:25); een nieuwere versie wordt afgeleid (R-014).
      return (
        <>
          <Paragraph>
            Versie {bericht.inhoud.versie}, gedeeld op {dagVan(bericht.inhoud.verstrektOp)}.
            {bericht.inhoud.versie > 1 && ' Deze versie vervangt de vorige.'}
          </Paragraph>
          {bericht.nieuwereVersie && (
            <Mededeling soort="info">
              Er is intussen een nieuwere versie van het verslag. U ziet altijd de laatste versie.
            </Mededeling>
          )}
          <Paragraph>
            <Link href={`/meldingen/${encodeURIComponent(bericht.melding)}/verslag`}>Bekijk het verslag</Link>
          </Paragraph>
        </>
      );
    case 'ontvangstbevestiging aanvraag':
      // De momentopname van de aanvraag (R-025): de datums blijven zoals ze bij het ontvangen golden (Awb 2:25).
      return (
        <>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Aangevraagd</dt>
            <dd>{bericht.inhoud.voorziening.naam}</dd>
            <dt>Aanvraagdatum</dt>
            <dd>{datum(bericht.inhoud.aanvraagdatum)}</dd>
            <dt>Beslissing uiterlijk op</dt>
            <dd>{datum(bericht.inhoud.beslistermijn.einddatum)}</dd>
          </dl>
          <Kaart titel="Wat gebeurt er nu?">
            <Paragraph>{bericht.inhoud.beslistermijn.uitleg}</Paragraph>
          </Kaart>
          <Paragraph>
            <Link href={`/meldingen/${encodeURIComponent(bericht.melding)}`}>Bekijk uw melding</Link>
          </Paragraph>
        </>
      );
    case 'beschikking':
      return (
        <>
          <Besluittekst
            besluit={bericht.inhoud}
            wet="Wmo 2015"
            voorziening={bericht.inhoud.voorziening.naam}
            opnieuw={
              <>
                Dat begint met <Link href="/melden">een nieuwe melding</Link>.
              </>
            }
          />
          <Paragraph>
            <Link href={`/meldingen/${encodeURIComponent(bericht.melding)}`}>Bekijk uw melding</Link>
          </Paragraph>
        </>
      );
    case 'aanvraag ingetrokken':
      return (
        <>
          <Intrekkingsbevestiging inhoud={bericht.inhoud} voorziening={bericht.inhoud.voorziening.naam} />
          <Paragraph>
            <Link href={`/meldingen/${encodeURIComponent(bericht.melding)}`}>Bekijk uw melding</Link>
          </Paragraph>
        </>
      );
    case 'reactie gevraagd':
      return (
        <>
          <Reactievraag vraag={bericht.inhoud} waarvoor={bericht.inhoud.voorziening.naam} />
          <Paragraph>
            <Link href={`/meldingen/${encodeURIComponent(bericht.melding)}`}>Bekijk uw melding</Link>
          </Paragraph>
        </>
      );
    case 'aanvulling gevraagd':
      return (
        <>
          <Aanvulvraag vraag={bericht.inhoud} waarvoor={bericht.inhoud.voorziening.naam} />
          <Paragraph>
            <Link href={`/meldingen/${encodeURIComponent(bericht.melding)}`}>Bekijk uw melding</Link>
          </Paragraph>
        </>
      );
    case 'doorgestuurd':
    case 'zaak gesloten':
      return (
        <>
          <Eindebevestiging
            inhoud={bericht.inhoud}
            betreft={bericht.inhoud.betreft}
            gegevens={[[`Uw ${bericht.inhoud.betreft} van`, datum(bericht.inhoud.ontvangenOp)]]}
          />
          <Paragraph>
            <Link href={`/meldingen/${encodeURIComponent(bericht.melding)}`}>Bekijk uw melding</Link>
          </Paragraph>
        </>
      );
  }
}

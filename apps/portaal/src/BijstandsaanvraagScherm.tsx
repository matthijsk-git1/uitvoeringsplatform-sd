import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import { toonBedrag } from './bedrag';
import { BestandVersturen } from './BestandVersturen';
import {
  type Bijstandsaanvraag,
  type Bijstandsbericht,
  type Bijstandsdocument,
  haalBijstandsaanvraag,
  type Leefvorm,
  voegBesluitVanDeRaadToe,
} from './bff';
import { dagVan, datum, maand } from './opmaak';
import { Schermkop } from './Schermkop';

// Eén eigen aanvraag voor bijzondere bijstand (R-060 tot en met R-062 van inkomen). Bestaat ze niet of is ze van een ander, dan staat er hetzelfde.

/** De enige kostensoort (R-060). */
export const KOSTENSOORT = 'bijzondere bijstand voor de eigen bijdrage bij een toevoeging';

export const LEEFVORMTEKST: Readonly<Record<Leefvorm, string>> = {
  alleen: 'Ik woon alleen',
  'met partner': 'Met mijn partner',
  'met kind': 'Met mijn kind of kinderen, zonder partner',
  'met anderen': 'Met iemand anders',
};

type Stand =
  | { soort: 'laden' }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' }
  | { soort: 'geladen'; aanvraag: Bijstandsaanvraag };

export function BijstandsaanvraagScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalBijstandsaanvraag(id).then(
      (aanvraag) => zetStand(aanvraag === undefined ? { soort: 'niet gevonden' } : { soort: 'geladen', aanvraag }),
      () => zetStand({ soort: 'fout' }),
    );
  }, [id]);

  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <>
          <Schermkop titel="Aanvraag niet gevonden" />
          <Mededeling soort="fout" rol="alert">
            U kunt deze aanvraag niet bekijken. Heeft u een vraag? Neem contact op met de gemeente.
          </Mededeling>
        </>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De aanvraag kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'geladen' && <Aanvraag aanvraag={stand.aanvraag} />}
    </>
  );
}

function Aanvraag({ aanvraag }: { aanvraag: Bijstandsaanvraag }) {
  return (
    <>
      <Schermkop titel="Bijzondere bijstand" zaaknummer={aanvraag.zaaknummer} />
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Zaaknummer</dt>
        <dd>{aanvraag.zaaknummer}</dd>
        <dt>Aangevraagd</dt>
        <dd>{KOSTENSOORT}</dd>
        <dt>Ontvangen op</dt>
        <dd>{datum(aanvraag.datumVanOntvangst)}</dd>
        <dt>Beslissing uiterlijk op</dt>
        <dd>{datum(aanvraag.beslissing.einddatum)}</dd>
        <dt>Berichten via dit portaal</dt>
        <dd>{aanvraag.instemmingPortaal ? 'ja' : 'nee'}</dd>
      </dl>
      {!aanvraag.instemmingPortaal && <Paragraph>U krijgt het besluit per post, niet via dit portaal.</Paragraph>}
      <BesluitVanDeRaad aanvraag={aanvraag.id} documenten={aanvraag.documenten} />
      <Vervolg {...aanvraag} />
      <Kaart titel="Wat u heeft ingevuld">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Met wie u woont</dt>
          <dd>{LEEFVORMTEKST[aanvraag.leefvorm]}</dd>
          <dt>Inkomen in {maand(aanvraag.inkomensmaand)}</dt>
          <dd>{toonBedrag(aanvraag.maandinkomen)}</dd>
          <dt>Vermogen</dt>
          <dd>
            {aanvraag.vermogen === null
              ? `niet meer dan ${toonBedrag(aanvraag.getoondeGrens)}`
              : toonBedrag(aanvraag.vermogen)}
          </dd>
          <dt>Rekeningnummer</dt>
          <dd>{aanvraag.rekeningnummer}</dd>
        </dl>
      </Kaart>
    </>
  );
}

/** Wat er nu gebeurt (R-061 en R-062). De teksten komen uit de API; het portaal verzint ze niet. */
export function Vervolg({ beslissing, behandeling }: Pick<Bijstandsaanvraag, 'beslissing' | 'behandeling'>) {
  return (
    <Kaart titel="Wat gebeurt er nu?">
      <Paragraph>{beslissing.uitleg}</Paragraph>
      {behandeling !== null && <Paragraph>{behandeling.uitleg}</Paragraph>}
    </Kaart>
  );
}

/** Het besluit van de Raad voor Rechtsbijstand: meteen na het aanvragen of later, en meer dan een keer als het eerste niet leesbaar was (R-060). */
export function BesluitVanDeRaad({
  aanvraag,
  documenten,
}: {
  aanvraag: string;
  documenten: readonly Bijstandsdocument[];
}) {
  const [toegevoegd, zetToegevoegd] = useState(documenten);
  return (
    <Kaart titel="Besluit van de Raad voor Rechtsbijstand">
      {toegevoegd.length === 0 ? (
        <Paragraph>
          De gemeente heeft het besluit nodig waarin staat hoe hoog uw eigen bijdrage is. Heeft u het nog niet? Dan kunt
          u het later hier toevoegen. Uw aanvraag is al ontvangen.
        </Paragraph>
      ) : (
        <ul className="uitvoeringsplatform-linklijst">
          {toegevoegd.map(({ id, toegevoegdOp }) => (
            <li key={id}>Uw besluit is ontvangen op {dagVan(toegevoegdOp)}.</li>
          ))}
        </ul>
      )}
      <BestandVersturen
        id="besluit-van-de-raad"
        label={
          toegevoegd.length === 0
            ? 'Kies het besluit'
            : 'Kies een ander bestand, bijvoorbeeld als het eerste niet goed leesbaar was'
        }
        uitleg="Staat er een omschrijving van uw rechtszaak in? Die mag u onleesbaar maken."
        knop="Besluit versturen"
        wat="bestand"
        waar="Uw aanvraag"
        gelukt="Uw besluit is verstuurd."
        verstuur={async (bestand, inzending) => {
          const document = await voegBesluitVanDeRaadToe(aanvraag, bestand, inzending);
          zetToegevoegd((eerder) => [...eerder.filter(({ id }) => id !== document.id), document]);
        }}
      />
    </Kaart>
  );
}

/** De ontvangstbevestiging als bericht (R-060): de datums blijven zoals ze toen golden. */
export function BijstandsberichtInhoud({ bericht }: { bericht: Bijstandsbericht }) {
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Ontvangen op</dt>
        <dd>{datum(bericht.inhoud.datumVanOntvangst)}</dd>
        <dt>Beslissing uiterlijk op</dt>
        <dd>{datum(bericht.inhoud.beslissing.einddatum)}</dd>
      </dl>
      <Vervolg {...bericht.inhoud} />
      <Paragraph>
        <Link href={`/bijstand/aanvragen/${encodeURIComponent(bericht.aanvraag)}`}>Bekijk uw aanvraag</Link>
      </Paragraph>
    </>
  );
}

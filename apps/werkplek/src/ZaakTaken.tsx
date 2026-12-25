import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { metPeildatum } from './adres';
import { correctieverzoekAnker, taakAnker } from './anker';
import type { Melding, Taak } from './bff/melding';
import { aanleiding, aanleidingOverdracht, aanleidingRetourtaak, isBesluittaak, taaksoort } from './opmaak';

/** Het ID uit /api/ik, of onbekend als dat verzoek mislukte. Het ID zelf blijft buiten beeld. */
export type Ik = { id: string } | 'onbekend' | undefined;

const KOLOMMEN = [
  { kop: 'Taak', smal: 'vrij' },
  { kop: 'Status', smal: 'accent' },
  { kop: 'Van wie', smal: 'vrij' },
  { kop: 'Actie', smal: 'acties' },
] as const;

export function ZaakTaken({ melding, ik, peildatum }: { melding: Melding; ik: Ik; peildatum: string | undefined }) {
  const open = melding.taken.filter((t) => t.status === 'open');
  const afgehandeld = melding.taken.filter((t) => t.status === 'afgehandeld');

  function tabel(taken: Taak[], bijschrift: string, medewerker: Exclude<Ik, undefined>) {
    return (
      <Tabel
        variant="overzicht"
        bijschrift={`${bijschrift} bij melding ${melding.zaaknummer}`}
        bijschriftVerborgen
        kolommen={KOLOMMEN}
        rijen={taken.map((t) => {
          const vanMij = medewerker !== 'onbekend' && t.eigenaar === medewerker.id;
          return {
            sleutel: t.id,
            cellen: [
              <strong key="taak">{taaksoort[t.soort]}</strong>,
              t.status,
              vanWie(t.eigenaar, medewerker),
              <div key="actie" className="zaak__actie">
                {t.status === 'open' && t.soort === 'correctieverzoek' && (
                  <span className="zaak__toelichting">{aanleiding.correctieverzoek}</span>
                )}
                {t.status === 'open' && t.soort === 'overdracht' && vanMij && (
                  <span className="zaak__toelichting">{aanleidingOverdracht(melding.vorigeConsulent)}</span>
                )}
                {t.status === 'open' && t.soort === 'retourbericht' && t.retourbericht && (
                  <span className="zaak__toelichting">{aanleidingRetourtaak(t.retourbericht)}</span>
                )}
                {actieBij(t, melding, peildatum, vanMij)}
              </div>,
            ],
          };
        })}
      />
    );
  }

  return (
    <Kaart variant="overzicht" titel="Taken">
      {melding.taken.length === 0 ? (
        <Paragraph>Er zijn geen taken bij deze melding.</Paragraph>
      ) : ik === undefined ? (
        <Paragraph>Bezig met laden…</Paragraph>
      ) : (
        <div className="zaak__taken">
          {open.length ? tabel(open, 'Taken', ik) : <Paragraph>Er zijn geen open taken bij deze melding.</Paragraph>}
          {afgehandeld.length > 0 && (
            <details>
              <summary>Afgehandelde taken ({afgehandeld.length})</summary>
              {tabel(afgehandeld, 'Afgehandelde taken', ik)}
            </details>
          )}
        </div>
      )}
    </Kaart>
  );
}

// V4: ook een afgehandeld correctieverzoek blijft te lezen op het verslag.
// De consulent handelt een eigen overdracht of retourtaak af in de actuele lijst van Mijn taken.
function actieBij(t: Taak, { id: melding, zaaknummer }: Melding, peildatum: string | undefined, vanMij: boolean) {
  if (isBesluittaak(t.soort))
    return (
      <Link href={metPeildatum(`/meldingen/${encodeURIComponent(melding)}/besluit`, peildatum)}>Bekijk besluit</Link>
    );
  if (t.soort === 'correctieverzoek' && t.correctieverzoek !== null) {
    const adres = metPeildatum(`/meldingen/${encodeURIComponent(melding)}/verslag`, peildatum);
    return <Link href={`${adres}#${correctieverzoekAnker(t.correctieverzoek)}`}>Bekijk correctieverzoek</Link>;
  }
  if (t.status === 'afgehandeld') return null;
  if (t.soort === 'mogelijke dubbele persoon') return 'Beoordelen kan nog niet.';
  if (vanMij && (t.soort === 'overdracht' || t.soort === 'retourbericht')) {
    return (
      <Link
        href={`${metPeildatum('/taken', peildatum)}#${encodeURIComponent(taakAnker(t.id))}`}
        aria-label={`Open in Mijn taken, ${taaksoort[t.soort]} bij melding ${zaaknummer}`}
      >
        Open in Mijn taken
      </Link>
    );
  }
  return null;
}

function vanWie(eigenaar: string | null, ik: Exclude<Ik, undefined>): string {
  if (eigenaar === null) return 'van niemand';
  if (ik === 'onbekend') return 'onbekend';
  return eigenaar === ik.id ? 'van jou' : 'van een collega';
}

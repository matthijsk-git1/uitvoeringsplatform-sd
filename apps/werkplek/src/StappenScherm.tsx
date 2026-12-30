import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { haalStappen, type Stap, type Stappenoverzicht } from './bff/stappen';
import { Lijstkaart, WachtOp } from './Lijstdelen';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';
import { Teamtabs } from './Teamtabs';
import './werkvoorraad.css';

// Waar ligt het werk (`/team/waar-ligt-het-werk`, R-083, ADR-0053): per eigen team en per stap hoeveel zaken er nu liggen en hoelang de langst
// wachtende. Alleen aantallen, dus één auditregel per team. Een stap openen is een eigen raadpleging (`./ZakenInStapScherm.tsx`).

/** Zoals de stap op het scherm heet. */
export const STAPNAAM: Record<Stap, string> = {
  toewijzen: 'Toewijzen',
  onderzoek: 'Onderzoek',
  aanvraag: 'Aanvraag doen',
  taak: 'Taak afhandelen',
  voorbereiden: 'Besluit voorbereiden',
  toetsen: 'Toetsen',
  vaststellen: 'Vaststellen',
  versturen: 'Versturen per post',
  antwoord: 'Antwoord van de aanbieder',
};

export const inDagen = (dagen: number): string => (dagen === 1 ? '1 dag' : `${dagen} dagen`);

const KOLOMMEN = [
  { kop: 'Stap', smal: 'vrij' },
  { kop: 'Wacht op' },
  { kop: 'Zaken nu' },
  { kop: 'Langst wachtend' },
] as const;

export function StappenScherm({ peildatum }: { peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Stappenoverzicht | 'fout'>();

  useEffect(() => {
    let actief = true;
    void haalStappen(peildatum)
      .catch(() => 'fout' as const)
      .then((overzicht) => {
        if (actief) zetStand(overzicht);
      });
    return () => {
      actief = false;
    };
  }, [peildatum]);

  const overzicht = stand === 'fout' ? undefined : stand;
  return (
    <div className="werkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Teamwerkvoorraad, waar ligt het werk">
          Teamwerkvoorraad<span className="uitvoeringsplatform-verborgen">, waar ligt het werk</span>
        </Schermkop>
        {overzicht && <span>Peildatum {datum(overzicht.peildatum)}.</span>}
      </div>
      <div role="status">{stand === undefined && <Paragraph>Aantallen per stap ophalen…</Paragraph>}</div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De aantallen per stap konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand !== undefined && (
        <Lijstkaart
          titel="Waar ligt het werk"
          tabbladen={<Teamtabs huidig="Waar ligt het werk" peildatum={peildatum} />}
          kop={undefined}
        >
          {overzicht?.teams.length === 0 && <Paragraph>Je bent van geen enkel team de teamleider.</Paragraph>}
          {overzicht && overzicht.teams.length > 0 && (
            <Paragraph>
              De dagen tellen vanaf het begin van de stap. Een andere consulent zet de telling niet terug. Kies een stap
              om de zaken te zien.
            </Paragraph>
          )}
          {overzicht?.teams.map((team) => (
            <Tabel
              key={team.id}
              variant="overzicht"
              bijschrift={team.naam}
              kolommen={KOLOMMEN}
              rijen={team.stappen.map(({ stap, wachtOp, aantal, langstWachtend }) => ({
                sleutel: stap,
                cellen: [
                  aantal === 0 ? (
                    STAPNAAM[stap]
                  ) : (
                    <Link
                      key="stap"
                      href={metPeildatum(`/team/waar-ligt-het-werk/${encodeURIComponent(team.id)}/${stap}`, peildatum)}
                    >
                      {STAPNAAM[stap]}
                      {/* Bij twee teams heet een link anders twee keer hetzelfde (WCAG 2.4.4). */}
                      <span className="uitvoeringsplatform-verborgen">, {team.naam}</span>
                    </Link>
                  ),
                  <WachtOp key="wacht-op" wie={wachtOp} />,
                  aantal,
                  langstWachtend === null ? 'geen' : inDagen(langstWachtend),
                ],
              }))}
            />
          ))}
        </Lijstkaart>
      )}
    </div>
  );
}

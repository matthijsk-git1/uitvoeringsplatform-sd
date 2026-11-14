import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';

// De doelbalk (lo-fi W2; lofi-walking-skeleton.md, "Wat we leerden"): bovenaan elk scherm dat persoonsgegevens
// raadpleegt staat met welk doel (R-005, ADR-0024), en dat de raadpleging in de audittrail komt.
//
// [A] Een vaste tekst per scherm (besluit 4 in docs/ontwerp/plan-werkplek-zaak-en-verslag.md), met het doel dat de
// route van dat scherm in de audit schrijft. Nagekeken in de API op 2026-11-14:
// - de werkvoorraad, `GET /werkvoorraad`: `onderzoek` (apps/api/src/wmo-melding/application/werkvoorraad-bekijken.ts);
// - de zaak, `GET /meldingen/:id`: `onderzoek` (melding-inzien.ts), en oppakken, `POST /meldingen/:id/oppakken`,
//   ook `onderzoek` (melding-oppakken.ts);
// - het verslag, `GET` en `PUT /meldingen/:id/verslag`: `onderzoek` (verslag-opstellen.ts), en delen,
//   `POST /meldingen/:id/verslag/verstrekken`, ook `onderzoek` (verslag-verstrekken.ts);
// - de documenten, `GET`, `POST /meldingen/:id/documenten`, het ophalen en het vrijgeven: `onderzoek`
//   (documenten-consulent.ts), met een auditregel per document in de lijst.
// De omschrijving volgt het doel `onderzoek` in apps/api/src/wmo-melding/domain/doel.ts: het onderzoek na een
// melding uitvoeren, grondslag Wmo 2015 art. 5.1.1 lid 1 (B-001). Kent een scherm meer dan één doel, dan komt het
// doel eerst als veld in de API; dan is deze tabel weg.

export interface Doel {
  /** De code van het doel zoals de audit hem schrijft (R-005). */
  code: string;
  /** Wat de medewerker met dit doel ziet, met de grondslag. */
  uitleg: string;
  /** Wanneer er een regel in de audittrail komt, als dat niet bij elke raadpleging is. */
  audit?: string;
}

export const DOELEN = {
  werkvoorraad: {
    code: 'onderzoek',
    uitleg:
      'Je ziet de meldingen die aan jou zijn toegewezen, voor het onderzoek na de melding (Wmo 2015, art. 5.1.1 lid 1).',
  },
  zaak: {
    code: 'onderzoek',
    uitleg: 'Je ziet wat je nodig hebt voor het onderzoek na deze melding (Wmo 2015, art. 5.1.1 lid 1).',
  },
  documenten: {
    code: 'onderzoek',
    uitleg:
      'Je ziet de documenten bij deze melding, voor het onderzoek na de melding (Wmo 2015, art. 5.1.1 lid 1). Elk document in de lijst telt als een raadpleging.',
  },
  // De teamwerkvoorraad, `GET /teamwerkvoorraad`: `termijnen bewaken` (teamwerkvoorraad-bekijken.ts, nagekeken op
  // 2026-11-14). De omschrijving en de grondslag volgen dat doel in doel.ts: bewaken dat de wettelijke termijnen
  // worden gehaald, zonder de inhoud; B-001, art. 2.3.2 lid 1 en art. 2.3.5 lid 2. Zonder inhoud: T4.
  // Sinds T2 (2026-11-14) vraagt het scherm ook `GET /mijn-teams` voor de namen en herverdeelt het
  // (`POST /meldingen/:id/herverdelen`): beide met het doel `werk verdelen` (mijn-teams-bekijken.ts,
  // melding-herverdelen.ts). [A] Een scherm met twee doelen, zonder het doel als veld in de API: de tweede staat in
  // de zin over de audit, als vaste tekst.
  teamwerkvoorraad: {
    code: 'termijnen bewaken',
    uitleg:
      'Je ziet van de meldingen van jouw teams de termijn, de status en aan wie ze zijn toegewezen, niet de inhoud ' +
      '(Wmo 2015, art. 2.3.2 lid 1 en art. 2.3.5 lid 2).',
    audit:
      'Deze raadpleging komt met dit doel in de audittrail. De namen van de consulenten van jouw teams komen er per ' +
      'team in met het doel werk verdelen, en elke toewijzing en herverdeling ook.',
  },
  // Het verslag: zonder verslag schrijft openen geen auditregel, want er zijn geen persoonsgegevens; een weigering,
  // elke keer opslaan en elke poging om te delen wel (R-012, R-014; verslag-opstellen.ts, verslag-verstrekken.ts). Een
  // correctie afhandelen (verwerken of niet overnemen) ook, met hetzelfde doel (R-017; correctie-afhandelen.ts, V4).
  verslag: {
    code: 'onderzoek',
    uitleg: 'Je ziet en schrijft het verslag van het onderzoek na deze melding (Wmo 2015, art. 5.1.1 lid 1).',
    audit:
      'Openen komt met dit doel in de audittrail als er al een verslag is of als het wordt geweigerd; elke keer ' +
      'opslaan, delen en een correctie afhandelen ook.',
  },
  // [A] Het contactmoment (W8): `POST /contactmomenten` schrijft `contact vastleggen`, maar alleen met een BSN, ook
  // bij een weigering; anoniem geen regel (R-019, GC-033). Registreren (`POST /contactmomenten/:id/melding`) schrijft
  // `melding ontvangen` (application/contactmoment.ts). De grondslag van `contact vastleggen` is een open vraag
  // (domain/doel.ts, B1.2); de balk noemt daarom geen grondslag.
  contactmoment: {
    code: 'contact vastleggen',
    uitleg: 'Je legt een vraag vast die geen melding is (R-019).',
    audit:
      'Met een BSN komt het vastleggen met dit doel in de audittrail, ook als het wordt geweigerd; een anoniem ' +
      'contactmoment niet. Registreren als melding komt erin met het doel melding ontvangen.',
  },
} as const satisfies Record<string, Doel>;

export function Doelbalk({ doel }: { doel: Doel }) {
  return (
    <Mededeling soort="neutraal">
      <p>
        <strong>Doel: {doel.code}.</strong> {doel.uitleg}{' '}
        {doel.audit ?? 'Deze raadpleging komt met dit doel in de audittrail.'}
      </p>
    </Mededeling>
  );
}

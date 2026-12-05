# V-34: Wie zich afmeldt voor de kennisgeving, krijgt geen e-mail

- Regel: R-021 (berichten en de kennisgeving); R-005
- Bron: binnen 48 uur een elektronische kennisgeving, tenzij de inwoner liet weten die niet te
  willen: B-007 art. 2:10 lid 1 [F]. De kennisgever beslist op de laatste voorkeur, op het moment
  van versturen; afgemeld geeft `niet verstuurd` met de reden, en daarna niets meer; elke poging is
  een rij en een auditregel op het bericht: R-021, ADR-0031 [P]. Systeemactor `kennisgever`, doel
  `kennisgeving sturen`: R-021, ADR-0031 [P].
- Peildatum: 2026-11-20 (vrijdag)
- Gegeven: [A] gemeente Vlietdorp. De laatste keuze van `P-1` voor de kennisgeving is: kennisgeving
  `nee`, adres `p1@example.org`. `P-1` heeft ingestemd met berichten via het portaal en meldt voor
  zichzelf; melding `M-1` bereikt het systeem op 2026-11-20 (vrijdag) om 14:00 Nederlandse tijd, en
  bericht `BER-1` (`ontvangstbevestiging`) is vanaf dat moment toegankelijk. Om 15:00 draait de
  kennisgever een ronde voor Vlietdorp.
- Verwacht:
  - `BER-1` staat bij de berichten van `P-1`;
  - bij `BER-1` staat precies één poging, met uitkomst `niet verstuurd` en reden `afgemeld`;
  - er gaat geen e-mail naar `p1@example.org`;
  - in de audittrail van Vlietdorp komt bij de ronde precies één regel bij: handeling
    `kennisgeving niet sturen`, objecttype `bericht`, object `BER-1`, actor de systeemactor
    `kennisgever`, doel `kennisgeving sturen`;
  - het adres `p1@example.org` staat in geen enkele auditregel;
  - een volgende ronde doet niets meer met `BER-1`.
- Toelichting:
  - Afmelden gaat vóór het adres: een opgegeven adres zonder kennisgeving geeft geen e-mail.
  - Het bericht staat er wel: afmelden gaat over de e-mail, niet over het portaal (art. 2:8 en
    2:19 onder b).
  - Per 2027-01-01 verandert wat de kennisgeving moet bevatten (art. 2:10 lid 2; besluit 15 in
    `docs/ontwerp/plan-vervolg-in-sporen.md`, spoor 8). Het recht om geen kennisgeving te willen
    ("tenzij") staat in lid 1, en lid 1 blijft gelijk [F] (`wetswijzigingen-2027-01-01.md`,
    punt 1). Deze case gaat alleen over lid 1 en zegt niets over de inhoud van de mail.
  - Gebouwd [F]: `besluit` (`domain/kennisgeving.ts`) en de kennisgever (`kennisgever.ts`).
    Getoetst in `domain/kennisgeving.test.ts` ("afgemeld: niet versturen, ook met een adres",
    "niet meer na een verzending of na bewust niet versturen") en
    `kennisgeving.integratie.test.ts` ("Kees is afgemeld: geen mail, een poging "niet
    verstuurd" met reden afgemeld").
  - Scenario: "Wie zich afmeldt voor de kennisgeving, krijgt geen e-mail" in
    `docs/ontwerp/concept-specificaties/berichten-en-kennisgeving.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld

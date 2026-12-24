# GC-215: Een vernietigde zaak komt ook na het verlies van de hele database niet terug

- Regel: R-036
- Bron: ST7 [P]; B-052 par. 1.4 [F]: ook kopieën niet meer beschikbaar; ADR-0041, aanvulling 2026-12-24 [P].
- Peildatum: 2042-02-24 (maandag)
- Gegeven: [A] gemeente Vlietdorp, met in het selectiebesluit de categorie 8.1.1 "Wmo-voorziening verstrekt":
  vijftien jaar, grondslag Wmo 2015 art. 5.3.4. Melding `M-1` van Kees de Hoop (`P-1`) is `afgerond`. De laatste
  wijziging is 2027-02-15 (maandag) en de vroegste dag van vernietigen 2042-02-15 (zaterdag). Op 2042-02-17 (maandag)
  gaf Tara akkoord op het vernietigen van `M-1`. Van die dag is er een back-up van Vlietdorp, met `M-1` erin. Op
  2042-02-18 (dinsdag) is `M-1` vernietigd, en daarna is het vernietigingsregister bijgewerkt. Op
  2042-02-24 is de hele database van Vlietdorp weg. De beheerder maakt een nieuwe, lege database en zet de back-up van
  2042-02-17 terug.
- Verwacht:
  1. Na het herstel bestaat `M-1` niet in de database.
  2. De verklaring van vernietiging staat er weer, met 2042-02-18 als dag van vernietigen.
  3. Bij `M-1` staat een auditregel `opnieuw vernietigen na herstel`.
- Toelichting:
  - Het verschil met GC-189: daar kent de database de verklaring zelf nog. Hier is ze met de database weg, en komt ze uit
    het vernietigingsregister in de objectopslag.
  - De auditregel `vernietigen` van 2042-02-18 is met de database verloren: hij stond niet in de back-up. Dat is alleen te
    voorkomen met een herstel naar een tijdstip (draaiboek `docs/draaiboeken/herstel-na-verlies.md`).
  - De test is een geval in `scripts/ci/test-herstel-register.sh`, met een echte back-up, een database die weggegooid wordt
    en een echt herstel. De objectopslag is daar nagebootst.
- Opgesteld door / datum: Claude Code / 2026-12-24

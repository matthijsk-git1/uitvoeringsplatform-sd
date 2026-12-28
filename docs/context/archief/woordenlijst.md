# Woordenlijst: archief (bewaren en vernietigen)

Gebruik deze begrippen ook in code. Wijzigingen via een pull request met bron. De begrippen van de melding en de
aanvraag staan in `docs/context/wmo-melding/woordenlijst.md` en `docs/context/wmo-aanvraag/woordenlijst.md` en
gelden hier ook.

Stand 2026-12-20: voorstel bij de regels R-034 tot en met R-036; nog niets gebouwd. De namen in de kolom Code zijn een
voorstel [P] tot ADR-0040 en ADR-0041 besloten zijn.

| Begrip | Code | Betekenis | Bron |
| --- | --- | --- | --- |
| Zaak | `Zaak` | De melding met alles wat erbij is vastgelegd, tot en met de beschikking en de toewijzing. De eenheid van bewaren en vernietigen. | R-034 [P]; B-052 par. 1.5 [F] |
| Selectiebesluit | `selectiebesluit` | Het besluit dat per categorie zegt of documenten bewaard of vernietigd worden en na hoe lang. Voor gemeenten tot een nieuw besluit de selectielijst van 2020. | B-022 art. 5.1, 12.2; B-052 [F] |
| Categorie | `Bewaarcategorie` | Een resultaat uit het selectiebesluit, met een nummer, een bewaartermijn en een grondslag, zoals 8.1.1 "Wmo-voorziening verstrekt". Een zaak zonder categorie heet "geen categorie". | B-052; B-038 art. 2.5 [F]; R-034 |
| Bewaartermijn | `bewaartermijn` | Het aantal jaren dat een zaak van een categorie ten minste bewaard blijft. | B-001 art. 5.3.4 lid 1; B-052 [F]; R-034 |
| Grondslag | `grondslag` | De bron waaruit de bewaartermijn volgt, zoals Wmo 2015 art. 5.3.4. | R-034 |
| Vastlegging | `vastlegging` | Een handeling die iets bij de zaak toevoegt of verandert. Een raadpleging, een weigering, een back-up en een herstel zijn dat niet. | R-034 [P] |
| Laatste wijziging | `laatsteWijziging` | De dag van de laatste vastlegging bij de zaak, in Nederlandse tijd. Afgeleid. | B-001 art. 5.3.4 lid 1 [F]; R-034 |
| Vroegste dag van vernietigen | `vroegsteDagVanVernietigen` | De laatste wijziging plus de bewaartermijn. Vanaf de dag erna staat de zaak op de vernietigingslijst. Afgeleid. | R-034 [P] |
| Toegekend tot en met | `toegekendTot` | De einddatum van de toekenning, uit de toewijzing aan de aanbieder. Zolang die dag niet voorbij is, staat de zaak niet op de vernietigingslijst. | R-035 [P] |
| Vernietigingslijst | `Vernietigingslijst` | De zaken van een gemeente waarvan de vroegste dag van vernietigen voorbij is en die niet zijn uitgezonderd. Afgeleid. | R-035 [P]; I-017 |
| Controle | `controle` | Het oordeel van de teamleider over een zaak op de lijst: akkoord of uitzonderen. | R-035 [P]; I-017 |
| Akkoord | `geefAkkoord` | De teamleider stemt in met het vernietigen van een zaak zoals ze nu is. Vervalt bij een nieuwe vastlegging. | R-035 [P] |
| Uitzonderen | `zonderUit` | De teamleider houdt een zaak van de lijst, met een reden en een einddatum. | B-001 art. 5.3.4 lid 1 [F]; R-035 [P] |
| Uitgezonderde zaak | `UitgezonderdeZaak` | Een zaak die nu niet op de lijst staat omdat haar uitzondering nog geldt. Staat in een eigen overzicht, met de reden. Afgeleid. | R-035 [P] |
| Vernietigen | `vernietig` | Het verwijderen van een zaak met alles wat erbij hoort, in de database en de objectopslag. Een beheercommando. | B-022 art. 5.3 [F]; R-036 |
| Verklaring van vernietiging | `Vernietigingsverklaring` | Wat er na het vernietigen van een zaak blijft: welke zaak, welke categorie, wanneer, uit welk systeem en hoe. Zonder persoonsgegevens van de inwoner. | B-038 art. 4.2 [F]; R-036 |
| Vernietigingsregister | `Vernietigingsregister` | Een kopie van alle verklaringen van vernietiging van een gemeente, met de objecten die nog weg moeten, buiten haar database. Voor een herstel als de database zelf weg is. | R-036 [P]; ADR-0041 |

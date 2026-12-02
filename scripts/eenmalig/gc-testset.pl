# Stap B4, eenmalig: de casussen GC-016 tot en met GC-052 met personen uit de testset (plan-testgegevens-brp-v.md).
# Gebruik, vanuit de map met de casussen: perl -pi <pad naar dit script> GC-*.md. Eerst de vaste zinnen, dan de namen.
if ($ARGV =~ /GC-021/) {
  s/achternaam Jansen, voornamen Sam, geboortedatum 1985-02-14, postcode 0000 ZZ en huisnummer 7\b/achternaam Prins, voornamen Paula, geboortedatum 1962-05-28, postcode 2512CK en huisnummer 13/g;
  s/achternaam Jansen, voornamen Sam, geboortedatum 1985-02-14, postcode 0000 YY en huisnummer 19\b/achternaam Prins, voornamen Paula, geboortedatum 1962-05-28, postcode 2516BA en huisnummer 7B/g;
}
if ($ARGV =~ /GC-022/) {
  s/Sam Jansen, geboortedatum 1985-02-14 en adres Voorbeeldstraat 7, 0000 ZZ Vlietdorp/Paula Prins, geboortedatum 1962-05-28 en adres Looijerstraat 13, 2512CK 's-Gravenhage/g;
  s/Sam Jansen, geboortedatum 1985-02-14(,| en) adres Voorbeeldstraat 19, 0000 YY Vlietdorp/Paula Prins, geboortedatum 1962-05-28$1 adres Binckhorstlaan 7B, 2516BA 's-Gravenhage/g;
}
s/geboortedatum 1985-02-14 en adres Voorbeeldstraat 7, 0000 ZZ Vlietdorp/geboortedatum 1967-04-19 en adres Groenewegje 135, 2515LR 's-Gravenhage/g;
s/geboortedatum 1988-04-12(,| en) adres Voorbeeldstraat 12, 0000 ZZ Vlietdorp/geboortedatum 1962-05-20$1 adres Javastraat 219B, 2585AK 's-Gravenhage/g;
s/\bSam\b/Kees/g; s/\bNoor\b/Marieke/g; s/\bJansen\b/de Hoop/g; s/\bMeijer\b/Zaal/g;

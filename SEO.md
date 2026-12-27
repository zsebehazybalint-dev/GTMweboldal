# SEO – kulcsszavak, élesítés, külső teendők

## Melyik oldal melyik keresésre készült

| Oldal | Fő keresések | Terület |
|---|---|---|
| `/` | autószerviz Bordány, autószerviz Szeged mellett | helyi |
| `szolgaltatasok.html` | autószerelő Bordány / Szeged, autójavítás | helyi |
| `hengerfej-felujitas.html` | hengerfej felújítás, hengerfej síkolás ár, nyomáspróba | országos |
| `mtz-traktor-hengerfej.html` | MTZ hengerfej felújítás, traktor hengerfej | országos |
| `szerelo-partner.html` | hengerfej felújítás szerelőműhelyeknek, árlista | országos |
| `kisteherauto-szerviz.html` | kisteherautó szerviz Szeged, Ducato / Iveco Daily szerviz | helyi |
| `futomu-beallitas.html` | futómű beállítás Szeged, kerékgeometria | helyi |
| `gumiszereles.html` | gumiszerelés, gumicsere Szeged / Bordány | helyi |
| `sebessegvalto-javitas.html` | sebességváltó javítás Szeged | helyi |
| `klimatoltes.html` | autóklíma töltés Szeged | helyi |
| `muszaki-vizsga.html` | műszaki vizsga ügyintézés Szeged | helyi |
| `autojavitas.html` | autójavítás Szeged | helyi |
| `gyorsszerviz.html` | gyorsszerviz, olajcsere Szeged | helyi |
| `automata-valto-olajcsere.html` | automata váltó olajcsere, váltó átmosás | helyi |
| `fekpad-lengescsillapito-meres.html` | fékpadi mérés, lengéscsillapító-mérés | helyi |
| `rakterhuto-szivargasvizsgalat.html` | raktérhűtő szivárgásvizsgálat | helyi |
| `lendkerek-kipufogotorok-koszorules.html` | lendkerék köszörülés, kipufogótorok síkolás | helyi |
| `tachograf-illesztes.html` | tachográf illesztés, tachográf csere Szeged | helyi |

A kulcsszavak a tényleges szolgáltatásokból indulnak ki, keresési volument nem mértünk.
Élesítés után a Search Console valós adatai alapján kell finomítani.

## Élesítés (amíg ez nincs meg, a Google semmit nem mutat az oldalból)

1. Minden `.html` fájlból törölni a `noindex, nofollow` sort és a fölötte lévő
   kommentet. **Kivétel: `404.html` és `koszonjuk.html`, ott marad.**
2. A `robots.txt`-ben az „ÉLES ÁLLAPOT" blokkot életbe léptetni.
3. A maradék `.placeholder` elemeket kitölteni vagy törölni (most nincs ilyen).
4. A Cloudflare Access védelmet kikapcsolni, a domaint a Workerhez kötni, és a
   `www.` változatot 301-gyel a `https://gtmautoszerviz.hu` címre irányítani.
5. Google Search Console: domain hitelesítése, `sitemap.xml` beküldése. Ugyanez
   a Bing Webmaster Toolsban.

## Az oldalon kívüli teendők (a helyi találatokhoz ezek döntők)

1. **Google Cégprofil:** elkészült (https://maps.google.com/maps?cid=1459100956286475840, helyazonosító: `ChIJeVDchDh_Q0cRQF7jzpbEPxQ`).
   Az útvonal-linkek és a JSON-LD erre mutatnak. Hátravan: a weboldal címe a profilban
   (élesítéskor), az első vélemények, a térképes jelölő ellenőrzése.
2. **Vélemények:** minden elégedett ügyféltől kérni, és mindegyikre válaszolni.
   Vásárolt vagy kitalált véleményt soha.
3. **Egyező adatok mindenhol:** GTM Autószerviz Kft., 6795 Bordány, Űrhajós utca 13.,
   +36 70 276 9240. A Q-Service profilban fel kell vetetni a weboldal címét; ott
   jelenleg a régi Gmail-cím áll.
4. **Helyi linkek:** cégkatalógusok, Bordány település honlapja, partnerek, Facebook.

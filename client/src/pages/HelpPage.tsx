import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Layout } from '../components/Layout';

// /ohje — how the plan, workout screen and progress features work, readable
// mid-workout. Sections are <details> so the page stays short on a phone;
// a #hash (e.g. /ohje#muoto) opens and scrolls to that section.

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <details id={id} className="group rounded-2xl border border-sand-200 bg-sand-50">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3.5 font-semibold text-ink">
        {title}
        <span className="text-ink-faint transition group-open:rotate-90">›</span>
      </summary>
      <div className="space-y-2 px-4 pb-4 text-sm leading-relaxed text-ink-soft">{children}</div>
    </details>
  );
}

const FORMAT_EXAMPLE = `# Kevät 2027
Kesto: 8 viikkoa
Tahti: 4–6 treeniä / vko
Tavoite: pakarat ja selkä

## Jalkatreeni 1
* Hack squat: 3 × 8–10 @ 80 kg
* Bootybuilder: 3 × 10–12 @ 64 kg
- Kaapelipotkut: 3 × 12–15 @ 10 kg (per jalka)
* Portaat: 30 min
> Lämmittely 5 min ennen kyykkyä

## Vatsat kotona
* Bicycle rutistukset: 3 × 20–25`;

export function HelpPage() {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el instanceof HTMLDetailsElement) {
      el.open = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash]);

  return (
    <Layout>
      <h1 className="mb-1 flex items-center gap-2 text-xl font-bold text-ink">
        <span>📖</span> Ohjeet
      </h1>
      <p className="mb-4 text-sm text-ink-muted">Avaa aihe napauttamalla.</p>

      <div className="space-y-2">
        <Section id="aloitus" title="📋 Ohjelman käyttöönotto">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>
              Kirjoita ensin <Link to="/profiili" className="text-terracotta">Profiiliin</Link> kohta{' '}
              <b>Oma tilanne</b>: treenijako, tavoitteet, vammat, aikataulu. AI käyttää sitä tärkeimpänä lähtötietona.
            </li>
            <li>
              Avaa <Link to="/ohjelma" className="text-terracotta">Ohjelma</Link> ja paina <b>📋 Kopioi AI:lle</b>.
              Leikepöydälle kopioituu ohje ja treenidatasi (8 viikon historia, kehitystrendit, nykyinen ohjelma).
            </li>
            <li>Liitä teksti Claudeen tai ChatGPT:hen ja pyydä ohjelma. Voit lisätä omia toiveita perään.</li>
            <li>
              Kopioi AI:n vastaus ja liitä se kohtaan <b>Tuo ohjelma</b>. Esikatselu näyttää, miten jokainen rivi
              ymmärrettiin.
            </li>
            <li>
              Jos liikettä ei löydy suoraan listastasi, valitse vastaava (≈ = ehdotus) tai <b>＋ Luo uusi liike</b>.
              Valinta muistetaan seuraavaa kertaa varten.
            </li>
            <li>
              Paina <b>Ota käyttöön</b>. Vanha ohjelma siirtyy arkistoon, historia säilyy.
            </li>
          </ol>
        </Section>

        <Section id="treeni" title="🏋️ Treeni ohjelman mukaan">
          <p>
            <b>Tänään → Seuraavaksi</b> ehdottaa sitä ohjelman treeniä, josta on pisin aika. Viikonpäiviä ei ole: jos
            treeni jää väliin, mitään ei kasaannu rästiin. <b>Valitse toinen</b> näyttää kaikki ohjelman treenit.
          </p>
          <p>
            Myös itse tehty treeni samalla nimellä (esim. "Selkätreeni" Kalenterista) lasketaan kiertoon.
          </p>
          <p>
            <b>Aloita</b> luo päivän treenin. Jos painat sitä uudelleen samana päivänä, sama treeni avautuu eikä
            tuplaa synny.
          </p>
          <p>
            Kesken oleva treeni: <b>Treeni</b>-välilehti ja Tänään-sivun vihreä <b>▶️ Jatka</b>-kortti vievät suoraan
            takaisin siihen, kunnes merkitset sen tehdyksi (tai 12 h ilman muutoksia).
          </p>
        </Section>

        <Section id="kirjaus" title="✏️ Sarjojen kirjaus treenin aikana">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <b>Tavoite 3 × 8–10 @ 80 kg</b> = 3 sarjaa, 8–10 toistoa, 80 kg. Tavoite näkyy myös harmaana vihjeenä
              tyhjissä kentissä.
            </li>
            <li>
              <b>Viimeksi 80 × 10, 10, 9</b> = mitä teit edellisellä kerralla.
            </li>
            <li>
              <b>＝</b> täyttää sarjaan tavoitteen (paino + toistoalueen yläraja). Muuta vain se, mikä poikkesi.
            </li>
            <li>
              Vain itse kirjatut luvut tallentuvat — tyhjäksi jätettyä tavoitetta ei koskaan tallenneta tehdyksi.
            </li>
            <li>
              <b>Valinnaiset (n)</b> = liikkeet, jotka voi jättää pois kiireisenä päivänä. Pelkät ydinliikkeet riittävät,
              ja koskemattomat valinnaiset poistuvat tallennettaessa.
            </li>
            <li>Desimaalit käyvät pilkulla tai pisteellä: 57,5 tai 57.5.</li>
            <li>
              Sarjat tallentuvat automaattisesti kirjoittaessa. <b>Merkitse tehdyksi</b> vaatii vähintään yhden
              kirjatun sarjan.
            </li>
            <li>Voit lisätä ja poistaa liikkeitä vapaasti — lisätyillä ei ole tavoitetta.</li>
          </ul>
        </Section>

        <Section id="muoto" title="📝 Ohjelman tekstimuoto">
          <p>AI kirjoittaa tämän muodon automaattisesti, mutta voit myös muokata ohjelmaa käsin ennen tuontia.</p>
          <pre className="whitespace-pre-wrap break-words rounded-lg bg-white/70 p-3 font-mono text-xs leading-relaxed text-ink">
            {FORMAT_EXAMPLE}
          </pre>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <code>#</code> ohjelman nimi (ensimmäinen rivi), <code>##</code> treenin nimi.
            </li>
            <li>
              <code>*</code> ydinliike (tehdään aina), <code>-</code> valinnainen.
            </li>
            <li>
              Tavoitteet: <code>3 × 8–10 @ 80 kg</code>, <code>5 × 5 @ 57,5 kg</code>, kehonpaino{' '}
              <code>3 × 15–20</code>, cardio <code>30 min</code>. <code>x</code> käy myös <code>×</code>:n paikalla.
            </li>
            <li>
              <code>(…)</code> rivin lopussa = huomio liikkeeseen, <code>&gt;</code> rivin alussa = huomio edelliseen
              liikkeeseen tai treeniin.
            </li>
            <li>
              <code>Kesto</code>, <code>Tahti</code> ja muut <code>Avain: arvo</code> -rivit ennen ensimmäistä treeniä
              ovat vapaaehtoisia.
            </li>
            <li>Virheellinen rivi näytetään rivinumerolla — sovellus ei arvaa korjausta.</li>
          </ul>
        </Section>

        <Section id="oma-tilanne" title="🧠 Oma tilanne ja AI">
          <p>
            Profiilin <b>Oma tilanne</b> -teksti liitetään treeniehdotuksiin, kehitysanalyyseihin ja ohjelman
            kopiointiin. Päivitä se, kun tilanne muuttuu (vamma, kiireinen jakso, uusi tavoite).
          </p>
          <p>
            AI-vastauksen alla oleva <b>🧠 Huomioi oma tilanteesi (päivitetty …)</b> kertoo, että teksti oli mukana ja
            kuinka vanha se on.
          </p>
          <p>
            <b>✨ Ehdota treeni</b> toimii yhä ohjelman ulkopuolisille päiville.
          </p>
        </Section>

        <Section id="kehitys" title="📈 Kehitys-sivun luvut">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <b>Arvioitu maksimi (1RM)</b> yhdistää painon ja toistot: 80 × 10 ja 90 × 6 ovat molemmat noin 107 kg.
              Myös toistojen lisääminen samalla painolla näkyy kehityksenä.
            </li>
            <li>
              <b>%/kk</b> = kehitysvauhti viimeisen 90 päivän trendinä. Yksittäinen poikkeava treeni ei heilauta
              tulosta.
            </li>
            <li>
              <b>Alustava</b> = alle 3 kertaa tehty, trendi on vielä epävarma eikä pääse nostoihin.
            </li>
            <li>
              <b>Ylläpito</b> = kehonpainoliikkeet. Ne eivät vaikuta kokonaiskehitykseen eivätkä nostoihin.
            </li>
            <li>
              <b>Jää eniten jälkeen</b> näyttää myös, montako kertaa liike on tehty ilman uutta ennätystä.
            </li>
          </ul>
        </Section>

        <Section id="ohjelman-hallinta" title="⚙️ Ohjelman hallinta">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <b>Vie tekstinä</b> kopioi ohjelman samassa muodossa — voit muokata sitä ja tuoda takaisin.
            </li>
            <li>
              <b>Kopioi AI:lle</b> aktiivisen ohjelman aikana sisältää myös nykyisen ohjelman ja montako treeniä olet
              tehnyt, joten AI voi jatkaa siitä.
            </li>
            <li>
              Kun <b>Kesto</b> täyttyy, ohjelmasivu ehdottaa seuraavaa ohjelmaa. Vanha toimii kunnes vaihdat sen.
            </li>
            <li>
              <b>Lopeta ohjelma</b> siirtää sen arkistoon. Tehdyt treenit säilyvät aina.
            </li>
            <li>
              Tavoitepainot pysyvät toistaiseksi ohjelman mukaisina — päivitä ne pyytämällä AI:lta uusi ohjelma.
            </li>
          </ul>
        </Section>
      </div>
    </Layout>
  );
}

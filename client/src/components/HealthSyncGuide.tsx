export function HealthSyncGuide() {
  return (
    <details className="mt-3 rounded-2xl border border-sand-200 bg-sand-50 p-4 text-sm text-ink-soft [&_summary]:cursor-pointer">
      <summary className="flex items-center gap-2 font-semibold text-ink">
        <span>📘</span> Ohje: Apple Health -askelsynkka (vain iPhone)
      </summary>

      <div className="mt-4 space-y-5">
        <p className="rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-700">
          Tämä ohje toimii vain iPhonella — Shortcuts-sovellus ja Apple Health ovat iOS:n omia
          ominaisuuksia, ei saatavilla Androidilla. Android-käyttäjät voivat edelleen syöttää askeleet
          käsin Tänään-sivulta.
        </p>
        <section>
          <h3 className="mb-1 font-medium text-ink">1. Hae API-avain</h3>
          <p>
            Luo avain yllä olevasta "API-avaimet"-osiosta (esim. nimellä "Shortcuts"). Kopioi se heti —
            sitä näytetään vain kerran.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-medium text-ink">2. Rakenna pikakuvake puhelimessa</h3>
          <p className="mb-2">
            Shortcuts-sovellus → "+" → lisää toiminnot tässä <strong>tarkassa järjestyksessä</strong>:
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              <strong>Find Health Samples</strong> — Sample Type: <em>Steps</em>, Date: <em>is Today</em>
            </li>
            <li>
              Napauta edellisen tulosta ja valitse <strong>"Calculate the sum of Health Samples"</strong> →{' '}
              <strong>Sum</strong>. Tätä käytetään myöhemmin <code>steps</code>-arvona — erillistä
              "Calculate Statistics" -toimintoa ei tarvita.
            </li>
            <li>
              <strong>Format Date</strong> — Date: <em>Current Date</em>, Format:{' '}
              <strong>Custom</strong> (ei "Short"!) → kirjoita kenttään tarkalleen{' '}
              <code>yyyy-MM-dd</code>
            </li>
            <li>
              <strong>Get Contents of URL</strong> — paina "Show More" ja täytä:
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>
                  URL: <code className="break-all">https://fitness.robinkarlsson.fi/api/step-entries</code>
                </li>
                <li>
                  Method: <strong>PUT</strong>
                </li>
                <li>
                  Headers — "Add new header" kahdesti:
                  <code className="ml-1">Authorization</code> = <code>Bearer ftk_...</code> (koko
                  avaimesi), ja <code className="ml-1">Content-Type</code> = <code>application/json</code>
                </li>
                <li>
                  Request Body → valitse <strong>JSON</strong>, lisää kaksi kenttää suoraan tähän (ei
                  erillistä Dictionary-toimintoa):
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    <li>
                      <code>date</code> — tyyppi <strong>Text</strong> — arvo: Format Date -tulos
                    </li>
                    <li>
                      <code>steps</code> — tyyppi <strong>Number</strong> — arvo: Sum-muuttuja
                    </li>
                  </ul>
                </li>
              </ul>
            </li>
          </ol>
        </section>

        <section>
          <h3 className="mb-1 font-medium text-ink">3. Tallenna ja testaa</h3>
          <p>
            Nimeä pikakuvake (esim. "Askelsynkka") ja paina "Done". Paina sitten ▶ (Play) testataksesi.
            iOS saattaa kysyä lupaa lähettää terveystietoja — valitse <strong>"Always Allow"</strong>.
            Tarkista lopuksi fitness.robinkarlsson.fi:n Tänään-sivulta, että askelmäärä täsmää Terveys-
            sovelluksen lukemaan.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-medium text-ink">4. Automatisoi joka ilta</h3>
          <p>
            Shortcuts → "Automaatio"-välilehti → "+" → "Luo henkilökohtainen automaatio" →{' '}
            <strong>Kellonaika</strong> (esim. 23:00, Toista: Päivittäin) → "Lisää toiminto" → valitse
            juuri tallentamasi pikakuvake → valitse <strong>"Run Immediately"</strong> (ei "Run After
            Confirmation", muuten se vain kysyy lupaa eikä aja itsestään) → "Valmis".
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-medium text-ink">Yleisimmät virheet</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Virhe "steps (number) are required"</strong> vaikka arvo näyttää oikealta → steps-
              kentän tyyppi on jäänyt "Text":ksi, vaihda "Number":ksi
            </li>
            <li>
              <strong>date-kenttä päätyy tyhjäksi</strong> ({'{}'}) → kentän tyyppi on vahingossa
              "Dictionary", vaihda "Text":ksi ja valitse Format Date -muuttuja uudelleen
            </li>
            <li>
              <strong>Pikakuvake jää jumiin / "request timed out"</strong> → testaa ensin pelkkä GET
              osoitteeseen <code>/api/health</code> ilman headereita/bodya nähdäksesi onko kyse
              verkkoyhteydestä vai itse PUT-pyynnön asetuksista
            </li>
            <li>
              <strong>Request Body ei näy ollenkaan</strong> → Method ei ole asetettu "PUT":ksi
            </li>
          </ul>
        </section>
      </div>
    </details>
  );
}

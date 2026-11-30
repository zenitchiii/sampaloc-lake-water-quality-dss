import "../../app/landing.css";
import {
  background,
  facts,
  footer,
  headings,
  limitations,
  method,
  objectives,
  references,
} from "../../lib/landing-content";
import CardGrid from "../../components/landing/CardGrid";
import Contact from "../../components/landing/Contact";
import FactsStrip from "../../components/landing/FactsStrip";
import Faq from "../../components/landing/Faq";
import Hero from "../../components/landing/Hero";
import Nav from "../../components/landing/Nav";
import ParametersTable from "../../components/landing/ParametersTable";
import PhotoBanner from "../../components/landing/PhotoBanner";
import Team from "../../components/landing/Team";

export default function Page() {
  return (
    <div className="landing-page" id="top">
      <Nav />
      <main>
        <div className="wrap">
          <Hero />
          <div className="rail">
            <div className="track">
              <div><FactsStrip /></div>
              <div aria-hidden="true"><FactsStrip /></div>
            </div>
          </div>
          <PhotoBanner />

          <section id="background">
            <h2>{headings.background}</h2>
            <div className="grid3"><CardGrid items={background} /></div>
          </section>

          <section>
            <h2>{headings.objectives}</h2>
            <div className="grid3"><CardGrid items={objectives} numbered /></div>
          </section>

          <section className="parameters-section">
            <span className="eyebrow">{facts[1].title}</span>
            <ParametersTable />
          </section>

          <section id="method">
            <h2>{headings.method}</h2>
            <div className="grid3"><CardGrid items={method.flow} numbered /></div>
            <div className="method-notes">
              <div className="card">
                <h3>{headings.regression}</h3>
                <p>{method.regression}</p>
              </div>
              <div className="card">
                <h3>{headings.validation}</h3>
                <p>{method.validation}</p>
              </div>
            </div>
          </section>

          <section id="limitations">
            <h2>{headings.limitations}</h2>
            <div className="card">
              <ul className="limitations-list">
                {limitations.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </section>

          <section id="team">
            <h2>{headings.team}</h2>
            <Team />
          </section>

          <section id="faqs">
            <h2>{headings.faqs}</h2>
            <Faq />
          </section>

          <section>
            <h2>{headings.references}</h2>
            <ul className="reference-list">
              {references.map(({ label, note }) => (
                <li key={label}>
                  <b>{label}</b>
                  {note && <span>{note}</span>}
                </li>
              ))}
            </ul>
          </section>

          <section id="contact">
            <Contact />
          </section>

          <footer>{footer}</footer>
        </div>
      </main>
    </div>
  );
}

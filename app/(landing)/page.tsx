import "../../app/landing.css";
import {
  background,
  facts,
  footer,
  headings,
  method,
  objectives,
} from "../../lib/landing-content";
import CardGrid from "../../components/landing/CardGrid";
import Contact from "../../components/landing/Contact";
import Faq from "../../components/landing/Faq";
import Hero from "../../components/landing/Hero";
import LiveRail from "../../components/landing/LiveRail";
import Nav from "../../components/landing/Nav";
import ParametersTable from "../../components/landing/ParametersTable";
import PhotoBanner from "../../components/landing/PhotoBanner";
import ScrollReveal from "../../components/landing/ScrollReveal";
import Team from "../../components/landing/Team";

export default function Page() {
  return (
    <div className="landing-page" id="top">
      <ScrollReveal />
      <Nav />
      <main>
        <div className="wrap">
          <Hero />
          <LiveRail />
          <PhotoBanner />

          <section id="background">
            <h2>{headings.background}</h2>
            <div className="grid3"><CardGrid items={background} /></div>
          </section>

          <section>
            <h2>{headings.objectives}</h2>
            <div className="grid4"><CardGrid items={objectives} numbered /></div>
          </section>

          <section className="parameters-section">
            <span className="eyebrow">{facts[1].title}</span>
            <ParametersTable />
          </section>

          <section id="method">
            <h2>{headings.method}</h2>
            <div className="grid4"><CardGrid items={method.flow} numbered /></div>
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

          <section id="team">
            <h2>{headings.team}</h2>
            <Team />
          </section>

          <section id="faqs">
            <h2>{headings.faqs}</h2>
            <Faq />
          </section>

          <section id="contact">
            <Contact />
          </section>

          <footer className="site-footer">
            <div className="footer-bottom">
              <span>{footer}</span>
              <a href="#top" className="footer-top">Back to top ↑</a>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
}

import Link from "next/link";
import { contact, headings, nav } from "../../lib/landing-content";

export default function Contact() {
  return (
    <>
      <div className="card rv">
        <h3>{contact.campus}</h3>
        <p>{contact.course}</p>
        <dl className="contact-details">
          <div>
            <dt>Representative</dt>
            <dd>{contact.representative}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </dd>
          </div>
          <div>
            <dt>Facebook</dt>
            <dd>{contact.facebook}</dd>
          </div>
        </dl>
      </div>
      <div className="band rv">
        <h2>{headings.cta}</h2>
        <Link className="btn" href={nav.dashboardHref}>
          {nav.dashboard}
        </Link>
      </div>
    </>
  );
}

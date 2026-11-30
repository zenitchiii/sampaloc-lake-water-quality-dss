import Link from "next/link";
import { hero } from "../../lib/landing-content";
import LakeMap from "./LakeMap";

export default function Hero() {
  return (
    <div className="hero">
      <div>
        <span className="eyebrow">{hero.eyebrow}</span>
        <h1>
          {hero.before} <em>{hero.highlight}</em> {hero.after}
        </h1>
        <p className="lead">{hero.subtext}</p>
        <div className="cta">
          {hero.buttons.map(({ label, href }, index) => (
            <Link className={index === 0 ? "btn" : "btn alt"} href={href} key={label}>
              {label}
            </Link>
          ))}
        </div>
      </div>
      <div className="landing-map">
        <LakeMap />
      </div>
    </div>
  );
}

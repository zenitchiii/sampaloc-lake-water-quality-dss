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
      </div>
      <div className="landing-map">
        <LakeMap />
      </div>
    </div>
  );
}

import { facts } from "../../lib/landing-content";

export default function FactsStrip() {
  return (
    <>
      {facts.map(({ title, text }) => (
        <div className="tile" key={title}>
          <small>{title}</small>
          <b>{text}</b>
        </div>
      ))}
    </>
  );
}

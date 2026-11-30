import { faqs } from "../../lib/landing-content";

export default function Faq() {
  return (
    <>
      {faqs.map(({ question, answer }) => (
        <details className="q rv" key={question}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>
      ))}
    </>
  );
}

import { limitations, parameters } from "../../lib/landing-content";

export default function ParametersTable() {
  return (
    <div className="card parameters-card rv">
      <div className="parameters-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Parameter</th>
              <th scope="col">Unit</th>
              <th scope="col">Guideline</th>
            </tr>
          </thead>
          <tbody>
            {parameters.map(({ parameter, unit, guideline }) => (
              <tr key={parameter}>
                <td>{parameter}</td>
                <td>{unit}</td>
                <td>{guideline}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">{limitations[2]}</p>
    </div>
  );
}

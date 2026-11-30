import { limitations } from "../../lib/landing-content";

const rows = [
  ["Dissolved oxygen", "mg/L", "Probe", "5.0–9.0"],
  ["Temperature", "°C", "Probe", "25–32"],
  ["pH", "—", "Probe", "6.5–8.5"],
  ["Turbidity", "NTU", "Sensor", "1–50"],
  ["TDS", "µS/cm", "Sensor", "50–800"],
] as const;

export default function ParametersTable() {
  return (
    <div className="card parameters-card rv">
      <div className="parameters-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Parameter</th>
              <th scope="col">Unit</th>
              <th scope="col">Sensor</th>
              <th scope="col">Guideline</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([parameter, unit, sensor, guideline]) => (
              <tr key={parameter}>
                <td>{parameter}</td>
                <td>{unit}</td>
                <td>{sensor}</td>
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

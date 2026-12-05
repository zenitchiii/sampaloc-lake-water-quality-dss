"use client";

import dynamic from "next/dynamic";
import { useState, type CSSProperties } from "react";
import type { FirebaseReading } from "../lib/firebase-reading";
import {
  PROTOTYPE_PARTS,
  PROTOTYPE_SUMMARY_SPECS,
  getPrototypePart,
  type PrototypePartId,
} from "../lib/prototype-spec";

const PrototypeViewer = dynamic(() => import("./prototype-viewer"), {
  ssr: false,
  loading: () => (
    <div className="proto-stage">
      <div className="proto-canvas-shell proto-loading">
        <p className="muted-note">Loading interactive 3D prototype model…</p>
      </div>
    </div>
  ),
});

const HARDWARE_TABLE = [
  { component: "pH-4502C pH Sensor", pin: "A0 (Arduino Nano)", type: "Analog", note: "9.4% lab error · Satisfactory" },
  { component: "SEN0237-A Dissolved Oxygen", pin: "A1 / A2 (Arduino Nano)", type: "Analog", note: "0.61% lab error · Very Satisfactory" },
  { component: "Analog TDS / EC Sensor", pin: "A1 / A2 (Arduino Nano)", type: "Analog", note: "3.02% lab error · Very Satisfactory" },
  { component: "DS18B20 Temperature", pin: "D4 (ESP32)", type: "Digital (1-Wire)", note: "8.57% lab error · Satisfactory" },
  { component: "SEN0189 Turbidity", pin: "GPIO34 / D3 (ESP32)", type: "Analog / Optical", note: "1.99% lab error · Very Satisfactory" },
  { component: "CN0296D 20×4 LCD", pin: "I2C 0x27 (ESP32 / Nano)", type: "I2C", note: "Local on-buoy readout" },
  { component: "NEO-6M GPS Module", pin: "RX D7 / TX D8 (ESP32)", type: "Digital (UART)", note: "Live lake coordinates" },
  { component: "25V Voltage Sensor", pin: "D6 / A3", type: "Analog / Digital", note: "12V battery monitoring" },
] as const;

export default function PrototypeSection({ reading }: { reading: FirebaseReading | null }) {
  const [selectedPart, setSelectedPart] = useState<PrototypePartId>("solar-panels");
  const [focusRequest, setFocusRequest] = useState<{ part: PrototypePartId; seq: number } | null>(null);

  const partIndex = PROTOTYPE_PARTS.findIndex((item) => item.id === selectedPart);
  const current = getPrototypePart(selectedPart);

  function selectAndFocus(id: PrototypePartId) {
    setSelectedPart(id);
    setFocusRequest((prev) => ({ part: id, seq: (prev?.seq ?? 0) + 1 }));
  }

  function stepPart(delta: number) {
    const nextIdx = (partIndex + delta + PROTOTYPE_PARTS.length) % PROTOTYPE_PARTS.length;
    selectAndFocus(PROTOTYPE_PARTS[nextIdx].id);
  }

  return (
    <>
      <div className="page-intro">
        <div>
          <h1>3D Prototype</h1>
          <p className="muted-note">Sampaloc Lake IoT buoy · Palconan, Patriarca, &amp; Uy (2026)</p>
        </div>
      </div>

      <div className="reg-kpis proto-kpis" aria-label="Prototype hardware summary">
        {PROTOTYPE_SUMMARY_SPECS.map((spec, index) => (
          <div className="reg-kpi" key={spec.label} style={{ "--i": index } as CSSProperties}>
            <span>{spec.label}</span>
            <strong>{spec.value}</strong>
            <small>{spec.detail}</small>
          </div>
        ))}
      </div>

      <div className="proto-layout">
        <div className="card proto-viewer-card">
          <PrototypeViewer
            reading={reading}
            selectedPart={selectedPart}
            onSelectPart={selectAndFocus}
            focusRequest={focusRequest}
          />
        </div>

        <div className="card proto-inspector-card" aria-live="polite">
          <div className="proto-inspector-head">
            <span className="chip or">{current.category}</span>
            <div className="proto-stepper">
              <button type="button" className="proto-step-btn" aria-label="Previous component" onClick={() => stepPart(-1)}>
                ←
              </button>
              <span className="proto-step-count">
                {partIndex + 1} / {PROTOTYPE_PARTS.length}
              </span>
              <button type="button" className="proto-step-btn" aria-label="Next component" onClick={() => stepPart(1)}>
                →
              </button>
            </div>
          </div>

          <h2 className="proto-part-title">{current.name}</h2>
          <p className="proto-part-spec">{current.pinOrSpec}</p>
          <p className="proto-part-summary">{current.summary}</p>

          <ul className="proto-part-list">
            {current.details.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>

          <div className="proto-inspector-divider" />

          <span className="lbl">Components</span>
          <div className="proto-subsystems" role="list">
            {PROTOTYPE_PARTS.map((part) => {
              const active = part.id === selectedPart;
              return (
                <button
                  key={part.id}
                  type="button"
                  role="listitem"
                  className={`proto-sub-item${active ? " on" : ""}`}
                  onClick={() => selectAndFocus(part.id)}
                >
                  <i style={{ background: part.accent }} aria-hidden="true" />
                  <span>{part.shortName}</span>
                  <small>{part.category}</small>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="card proto-table-card">
        <div className="reg-card-head">
          <span className="lbl">Pin assignment &amp; lab accuracy</span>
          <span className="reg-pill-hint">CHEMPRO lab reference</span>
        </div>
        <div className="proto-table-wrap">
          <table className="proto-table">
            <thead>
              <tr>
                <th>Component</th>
                <th>Microcontroller Pin / Bus</th>
                <th>Signal Type</th>
                <th>Validation / Role</th>
              </tr>
            </thead>
            <tbody>
              {HARDWARE_TABLE.map((row) => (
                <tr key={row.component}>
                  <td><strong>{row.component}</strong></td>
                  <td><code>{row.pin}</code></td>
                  <td>{row.type}</td>
                  <td>{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

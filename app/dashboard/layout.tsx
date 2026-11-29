import Dashboard, { type DashboardSource } from "../../components/dashboard";
import firebaseExport from "../../firmware/firebase-export.json";
import { parseFirebaseReading } from "../../lib/firebase-reading";
import { gpsTrackingEnabled } from "../../lib/firebase-source";

export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: React.ReactNode }) {
  const source: DashboardSource = process.env.DASHBOARD_DATA_SOURCE === "demo"
    ? { kind: "demo" }
    : process.env.FIREBASE_DATABASE_URL?.trim()
      ? { kind: "firebase", gpsTracking: gpsTrackingEnabled() }
      : { kind: "export", result: parseFirebaseReading(firebaseExport.Data) };
  return <Dashboard source={source}>{children}</Dashboard>;
}

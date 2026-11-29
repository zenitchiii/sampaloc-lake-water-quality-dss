import type { Parameter } from "../lib/mock-data";
import { readingStatus } from "../lib/reading-status";

export default function ReadingStatus({ parameter, value }: { parameter: Parameter; value: number | null }) {
  const status = readingStatus(parameter, value);
  if (!status) return null;

  return <span className="reading-status" data-status={status}
    title={status === "Critical" ? "Above normal in the study’s reference ranges" : undefined}>{status}</span>;
}

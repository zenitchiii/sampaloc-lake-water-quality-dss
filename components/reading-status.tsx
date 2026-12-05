import { rangeStatus, type Parameter } from "../lib/mock-data";

export default function ReadingStatus({ parameter, value }: { parameter: Parameter; value: number | null }) {
  const status = rangeStatus(parameter, value);
  return <span className="reading-status" data-status={status}>{status}</span>;
}

import { HomeView } from "../../components/dashboard";
import { mapPreview, type MapQuery } from "../../lib/map-locations";

export default async function Page({ searchParams }: { searchParams: Promise<MapQuery> }) {
  return <HomeView preview={mapPreview(await searchParams)} />;
}

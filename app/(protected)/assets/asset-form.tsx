import { saveAsset } from "../registry-actions";
import { criticalities, listLocations, statuses, type Asset } from "../registry-data";
import { RegistryForm } from "../registry-form";

export async function AssetForm({ asset }: { asset?: Asset }) {
  const locations = (await listLocations()).filter((location) => !location.archived_at);
  if (!locations.length) return <p>Create an active location before adding an asset.</p>;
  return (
    <RegistryForm action={saveAsset.bind(null, asset?.id ?? null)} cancel={asset ? `/assets/${asset.id}` : "/assets"} fields={[
      { name: "code", label: "Asset code", value: asset?.code, max: 40, required: true },
      { name: "name", label: "Asset name", value: asset?.name, max: 120, required: true },
      { name: "location_id", label: "Location", value: asset?.location_id, required: true,
        options: [{ value: "", label: "Choose a location" }, ...locations.map(({ id, name, code }) => ({ value: id, label: `${name} (${code})` }))] },
      { name: "criticality", label: "Criticality", value: asset?.criticality ?? "medium", required: true,
        options: Object.entries(criticalities).map(([value, label]) => ({ value, label })) },
      { name: "status", label: "Status", value: asset?.status ?? "operational", required: true,
        options: Object.entries(statuses).map(([value, label]) => ({ value, label })) },
      { name: "commissioned_at", label: "Commissioned date", value: asset?.commissioned_at, type: "date" },
      { name: "model", label: "Model", value: asset?.model, max: 100 },
      { name: "serial", label: "Serial number", value: asset?.serial, max: 100 },
    ]} />
  );
}

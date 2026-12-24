import { adminEvent } from "@/lib/admin-data";
import { listResources } from "@/lib/resources";
import { PhotosForm, ResourceList } from "@/ui/admin/resources";

export default async function ResourcesAdmin({ params }: { params: Promise<{ id: string }> }) {
  const e = await adminEvent((await params).id);
  return (
    <div className="stack">
      <ResourceList id={e.id} items={await listResources(e.id, false)} />
      <PhotosForm id={e.id} url={e.photo_url ?? ""} note={e.photo_note} pass={e.photo_pass ?? ""} />
    </div>
  );
}

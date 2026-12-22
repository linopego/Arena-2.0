import { loadMap } from "@/core/load-map";
import { OutputCanvas } from "@/output/output-canvas";

export const dynamic = "force-dynamic";

export default async function OutputPage({ searchParams }: PageProps<"/output">) {
  const [result, { fit }] = await Promise.all([loadMap(), searchParams]);
  if (!result.ok) {
    return (
      <ul className="p-6 text-sm text-neutral-500">
        {result.errors.map((error) => (
          <li key={error}>{error}</li>
        ))}
      </ul>
    );
  }
  return <OutputCanvas map={result.map} fit={fit === "1"} />;
}

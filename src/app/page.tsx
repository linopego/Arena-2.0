import { loadMap } from "@/core/load-map";

export const dynamic = "force-dynamic";

export default async function Home() {
  const result = await loadMap();

  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="text-3xl font-semibold">Regia Gelsi</h1>

      {result.ok ? (
        <>
          <p className="mt-2 text-neutral-400">
            {result.map.name}, canvas {result.map.width}×{result.map.height}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href="/output?fit=1" className="rounded-lg bg-red-700 px-5 py-4 text-center font-medium hover:bg-red-600">
              Guarda l&apos;anteprima
            </a>
            <a href="/output" className="rounded-lg border border-neutral-700 px-5 py-4 text-center font-medium hover:bg-neutral-900">
              Apri l&apos;uscita a grandezza reale
            </a>
          </div>
          <table className="mt-10 w-full text-left tabular-nums">
            <thead className="text-sm text-neutral-400">
              <tr>
                <th className="py-2 font-normal">Schermo</th>
                <th className="py-2 font-normal">Dimensioni</th>
                <th className="py-2 font-normal">Posizione</th>
              </tr>
            </thead>
            <tbody>
              {result.map.screens.map((s) => (
                <tr key={s.name} className="border-t border-neutral-800">
                  <td className="py-3 font-medium">{s.name}</td>
                  <td className="py-3">{s.width}×{s.height}</td>
                  <td className="py-3">x {s.x}, y {s.y}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <section className="mt-6 rounded-lg border border-red-900 p-5">
          <h2 className="font-medium">La mappa ha errori: correggi config/mappa.json</h2>
          <ul className="mt-3 list-disc pl-5 text-neutral-300">
            {result.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

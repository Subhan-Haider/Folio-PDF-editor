export default async function Reopen({ params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  return (
    <main className="items-center justify-center gap-4 px-6 text-center">
      <h1 className="max-w-full break-all text-xl font-semibold">{filename}</h1>
      <p>This PDF stayed in the original tab. Choose the file again to reopen it.</p>
      <a className="rounded-lg bg-indigo-600 px-5 py-3 text-white" href="/">Return to Folio</a>
    </main>
  );
}

import { notFound } from "next/navigation";
import { EditorClient } from "../../../components/prototype/editor-client";

interface DocumentMeta {
  title: string;
  demo: "complete" | "break" | "empty";
}

const DOCUMENTS: Record<string, DocumentMeta> = {
  "yalta-loop": { title: "Кольцо в Ялте", demo: "complete" },
  "livadia-gaspra": { title: "Ливадия — Гаспра", demo: "break" },
  "morning-run": { title: "Утренний бег", demo: "complete" },
  new: { title: "Без названия", demo: "empty" },
};

/** Editor route of the static prototype; no document is loaded or stored. */
export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const document = DOCUMENTS[id];

  if (!document) {
    notFound();
  }

  return <EditorClient docId={id} title={document.title} initialDemo={document.demo} />;
}

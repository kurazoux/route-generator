import { notFound } from "next/navigation";
import { SettingsClient } from "../../../../components/prototype/settings-client";

const TITLES: Record<string, string> = {
  "yalta-loop": "Кольцо в Ялте",
  "livadia-gaspra": "Ливадия — Гаспра",
  "morning-run": "Утренний бег",
  new: "Без названия",
};

/** Goal screen of the static prototype (`UX-97`). */
export default async function SettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const title = TITLES[id];

  if (!title) {
    notFound();
  }

  return <SettingsClient docId={id} title={title} />;
}

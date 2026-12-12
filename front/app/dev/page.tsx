import type { Metadata } from "next";
import { DevConsole } from "../../components/dev-console";

export const metadata: Metadata = {
  title: "route-generator · dev",
  description:
    "Отладочная панель: конфиг, веса пресетов, векторы признаков и сырой ответ API.",
};

/** Developer console route. */
export default function DevPage() {
  return <DevConsole />;
}

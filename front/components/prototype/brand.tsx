import Link from "next/link";
import { Icon } from "./icon";

/** Product mark; links back to the document list. */
export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="route-generator — к списку маршрутов">
      <span className="brand-mark" aria-hidden="true">
        <Icon name="route" size={17} />
      </span>
      <span>route-generator</span>
      <span className="prototype-chip">прототип</span>
    </Link>
  );
}

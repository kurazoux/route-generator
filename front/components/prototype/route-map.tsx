export type RouteMapVariant = "loop" | "line" | "break" | "skeleton" | "empty";

interface RouteMapProps {
  variant: RouteMapVariant;
  /** Compact preview for document cards: hides labels and map furniture. */
  mini?: boolean;
}

const LOOP_PATH =
  "M300 360 C345 300 430 282 505 300 C585 320 625 382 595 445 C560 512 458 522 385 482 C312 442 265 414 300 360 Z";

const LINE_PATH = "M230 400 C320 350 420 335 520 300 C610 268 700 278 780 330";

const BREAK_LEFT = "M250 400 C330 355 400 340 470 330";
const BREAK_RIGHT = "M560 305 C640 280 710 292 770 340";

const SKELETON_PATH = "M300 360 C360 300 460 285 540 320 C620 356 640 430 585 478";

const LOOP_NODES: [number, number][] = [
  [300, 360],
  [430, 296],
  [560, 323],
  [592, 445],
  [425, 500],
];

const LINE_NODES: [number, number][] = [
  [230, 400],
  [430, 328],
  [620, 280],
  [780, 330],
];

const BREAK_NODES: [number, number][] = [
  [250, 400],
  [470, 330],
  [560, 305],
  [770, 340],
];

const SKELETON_NODES: [number, number][] = [
  [300, 360],
  [430, 295],
  [540, 320],
  [585, 478],
];

function RouteLine({ d, dashed = false }: { d: string; dashed?: boolean }) {
  return (
    <>
      <path className="map-route-casing" d={d} />
      <path className={`map-route${dashed ? " is-dashed" : ""}`} d={d} />
    </>
  );
}

function Nodes({
  points,
  start = true,
}: {
  points: [number, number][];
  start?: boolean;
}) {
  return (
    <g>
      {points.map(([x, y], index) => (
        <g key={`${x}-${y}`} className="map-node">
          <circle cx={x} cy={y} r={index === 0 && start ? 8 : 6} />
          {index === 0 && start ? (
            <text className="map-node-label" x={x} y={y + 3.5}>
              С
            </text>
          ) : null}
        </g>
      ))}
    </g>
  );
}

function RequiredFlag({
  x,
  y,
  covered,
  label,
}: {
  x: number;
  y: number;
  covered: boolean;
  label: string;
}) {
  return (
    <g className={`map-required${covered ? " is-covered" : ""}`}>
      <circle cx={x} cy={y} r="10" />
      <path d={`M${x - 2.5} ${y + 5}V${y - 6}h7l-1.6 3 1.6 3h-7`} />
      <text x={x + 14} y={y + 4}>
        {label}
      </text>
    </g>
  );
}

/** Stylised static map used by the UX prototype. No routing or geo data. */
export function RouteMap({ variant, mini = false }: RouteMapProps) {
  const label =
    variant === "empty"
      ? "Пустая карта: поставьте старт"
      : variant === "skeleton"
        ? "Карта: предложенный каркас кольца"
        : variant === "break"
          ? "Карта: маршрут разорван на две части"
          : "Карта: кольцевой маршрут в Ялте";

  return (
    <svg
      className={`route-map${mini ? " is-mini" : ""}`}
      viewBox="0 0 900 620"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={label}
    >
      <rect className="map-sea" width="900" height="620" fill="#cfe3e6" />

      <path
        className="map-land"
        d="M0 430 C110 405 210 445 330 430 C450 414 560 450 680 436 C780 424 850 442 900 428 L900 0 L0 0 Z"
        fill="#ece7db"
      />
      <path
        className="map-coast"
        d="M0 430 C110 405 210 445 330 430 C450 414 560 450 680 436 C780 424 850 442 900 428"
        fill="none"
        stroke="#e7d8b2"
        strokeWidth="9"
        opacity="0.8"
      />

      <g className="map-contours" fill="none" stroke="#d9d2c2" strokeWidth="1.2">
        <path d="M50 120 C180 80 300 150 420 110 S650 60 820 120" />
        <path d="M20 190 C150 150 280 220 410 180 S660 130 860 200" />
        <path d="M0 265 C130 225 250 300 390 260 S650 210 900 280" />
        <path d="M90 330 C200 300 300 350 410 320 S620 285 780 330" />
      </g>

      <g className="map-roads" fill="none" stroke="#d4ccbc" strokeWidth="2">
        <path d="M100 520 C180 420 260 360 380 330 C500 300 600 260 760 210" />
        <path d="M220 80 C260 180 360 240 470 280 C580 320 680 380 760 500" />
        <path d="M40 340 C160 350 260 300 360 260" />
        <path d="M520 80 C540 160 520 230 470 280" />
        <path d="M120 220 C220 210 310 230 380 270" />
      </g>

      <g className="map-labels">
        <text x="118" y="510" className="map-label is-town">
          Ялта
        </text>
        <text x="360" y="382" className="map-label">
          Ливадия
        </text>
        <text x="632" y="358" className="map-label">
          Гаспра
        </text>
        <text x="690" y="150" className="map-label is-peak">
          Ай-Петри
        </text>
        <text x="748" y="570" className="map-label is-sea">
          Чёрное море
        </text>
      </g>

      {variant === "loop" ? (
        <>
          <RouteLine d={LOOP_PATH} />
          <Nodes points={LOOP_NODES} />
        </>
      ) : null}

      {variant === "line" ? (
        <>
          <RouteLine d={LINE_PATH} />
          <Nodes points={LINE_NODES} />
        </>
      ) : null}

      {variant === "break" ? (
        <>
          <RouteLine d={BREAK_LEFT} />
          <RouteLine d={BREAK_RIGHT} />
          <Nodes points={BREAK_NODES} start={false} />
          <g className="map-break">
            <circle cx="470" cy="330" r="12" />
            <circle cx="560" cy="305" r="12" />
            <path d="M482 328 L548 308" />
            <text x="493" y="303">
              разрыв
            </text>
          </g>
        </>
      ) : null}

      {variant === "skeleton" ? (
        <>
          <RouteLine d={SKELETON_PATH} dashed />
          <path className="map-closure" d="M585 478 C520 500 390 470 300 360" />
          <Nodes points={SKELETON_NODES} />
          <text className="map-closure-label" x="430" y="505">
            замыкание 1.1 км
          </text>
        </>
      ) : null}

      {variant === "empty" ? (
        <g className="map-empty">
          <circle cx="450" cy="350" r="13" />
          <circle cx="450" cy="350" r="30" />
          <text x="450" y="404">
            поставьте старт
          </text>
        </g>
      ) : null}

      {variant !== "empty" ? (
        <g>
          <RequiredFlag x={520} y={420} covered label="1" />
          <RequiredFlag x={690} y={258} covered label="2" />
          <RequiredFlag x={342} y={462} covered={false} label="3" />
        </g>
      ) : null}

      <g className="map-scale">
        <path d="M40 588h90" />
        <path d="M40 583v10M130 583v10" />
        <text x="40" y="575">
          1 км
        </text>
      </g>
    </svg>
  );
}

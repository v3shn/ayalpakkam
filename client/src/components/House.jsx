/**
 * A house whose light shows how someone is today.
 *   on       checked in
 *   off      missed the check-in
 *   waiting  not due yet
 */
export default function House({ state = 'waiting', shape = 0 }) {
  const Shape = SHAPES[shape % SHAPES.length];
  return (
    <svg className={`house is-${state}`} viewBox="0 0 160 134" aria-hidden="true">
      <Shape />
    </svg>
  );
}

const Window = ({ x, y, size = 18 }) => <rect className="glass" x={x} y={y} width={size} height={size} rx="1" />;
const Lamp = ({ x, y }) => (
  <>
    <circle className="glow" cx={x} cy={y} r="15" />
    <circle className="lamp" cx={x} cy={y} r="4" />
  </>
);

/** Tiled roof with a front gable and a pillared veranda. */
function Tiled() {
  return (
    <>
      <rect className="wall" x="26" y="74" width="108" height="60" />
      <path className="roof" d="M6 80 38 40h84l32 40z" />
      <path className="ridge" d="M54 70 80 30l26 40z" />
      <rect className="door" x="69" y="96" width="22" height="38" />
      <Window x="42" y="94" />
      <Window x="100" y="94" />
      <rect className="ridge" x="30" y="80" width="4" height="54" />
      <rect className="ridge" x="126" y="80" width="4" height="54" />
      <Lamp x={80} y={86} />
    </>
  );
}

/** Two floors with a tiled canopy over the ground floor. */
function TwoFloors() {
  return (
    <>
      <rect className="wall" x="28" y="80" width="104" height="54" />
      <rect className="wall" x="42" y="34" width="76" height="42" />
      <path className="roof" d="M32 38 54 12h52l22 26z" />
      <path className="roof" d="M16 84 30 70h100l14 14z" />
      <Window x="54" y="46" size={16} />
      <Window x="90" y="46" size={16} />
      <Window x="40" y="98" />
      <Window x="102" y="98" />
      <rect className="door" x="69" y="98" width="22" height="36" />
      <Lamp x={80} y={91} />
    </>
  );
}

/** A small house beside a coconut palm. */
function WithPalm() {
  return (
    <>
      <path className="ridge" d="M20 134c1-34 4-64 12-94l5 1c-7 31-10 60-10 93z" />
      <path className="roof" d="M35 42C24 30 10 32 3 44c12-6 22-6 32-2zM35 42c-10-2-22 6-24 20 7-10 14-17 24-20zM35 42c-2-15 6-26 20-28-7 7-14 16-20 28zM35 42C31 28 20 18 8 20c11 4 19 11 27 22zM35 42c10-8 22-6 29 5-11-6-20-7-29-5zM35 42c8 2 15 9 15 22-4-10-8-16-15-22z" />
      <rect className="wall" x="52" y="84" width="92" height="50" />
      <path className="roof" d="M38 88 62 54h70l24 34z" />
      <rect className="door" x="62" y="100" width="20" height="34" />
      <Window x="94" y="100" />
      <Window x="118" y="100" />
      <Lamp x={72} y={93} />
    </>
  );
}

const SHAPES = [Tiled, TwoFloors, WithPalm];

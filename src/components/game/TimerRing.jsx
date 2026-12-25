const LENGTH = 2 * Math.PI * 26;

export default function TimerRing({ seconds, part, hurry }) {
  return (
    <div
      role="timer"
      aria-label={`נשארו ${seconds} שניות`}
      className={`relative grid h-16 w-16 place-items-center rounded-full ${hurry ? "bg-red" : "bg-felt-deep"}`}
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r="26"
          fill="none"
          strokeWidth="6"
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - part)}
          className={`transition-[stroke-dashoffset] duration-200 ease-linear ${hurry ? "stroke-cream" : "stroke-brass"}`}
        />
      </svg>
      <span key={hurry ? seconds : "calm"} className={`text-2xl font-bold tabular-nums leading-none ${hurry ? "pop" : ""}`}>
        {seconds}
      </span>
    </div>
  );
}

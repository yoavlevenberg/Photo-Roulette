// A row of options where exactly one is chosen.
export function Choice({ title, options, value, onChange }) {
  return (
    <div role="group" aria-label={title}>
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-2 grid grid-cols-3 overflow-hidden rounded-xl border-2 border-felt-line/80">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`h-12 border-felt-line/80 font-semibold transition-colors [&:not(:first-child)]:border-s-2 ${
              value === option.value ? "bg-cream text-ink" : "text-cream"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

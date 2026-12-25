const STEPS = [
  { title: "פותחים חדר", text: "ושולחים לחברים את הקישור או את הקוד." },
  { title: "מעלים תמונות", text: "עד 5 לכל אחד. הן נמחקות אחרי המשחק." },
  { title: "מנחשים של מי", text: "ככל שעונים מהר יותר, מקבלים יותר נקודות." },
];

export default function HowItWorks() {
  return (
    <ol className="grid gap-4 border-t-2 border-felt-line/30 pt-6 sm:grid-cols-3 sm:gap-8">
      {STEPS.map((step, index) => (
        <li key={step.title} className="flex gap-3">
          <span className="text-3xl font-bold leading-none text-brass">{index + 1}</span>
          <div>
            <h2 className="font-bold">{step.title}</h2>
            <p className="text-sm text-cream-soft">{step.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

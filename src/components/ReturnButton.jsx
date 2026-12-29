// For someone who joined from one browser and came back from another.
export default function ReturnButton({ name, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-ink px-4 py-2 font-semibold text-ink"
    >
      <span className="min-w-0 break-words">זה אני, {name}. להחזיר אותי למשחק</span>
    </button>
  );
}

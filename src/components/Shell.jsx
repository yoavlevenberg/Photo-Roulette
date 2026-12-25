import { Link } from "react-router-dom";

export default function Shell({ children }) {
  return (
    <div className="table-felt min-h-svh overflow-clip">
      <div className="mx-auto screen-pad w-full max-w-lg sm:max-w-2xl">{children}</div>
    </div>
  );
}

export function MessageScreen({ title, text }) {
  return (
    <Shell>
      <div className="flex min-h-[70svh] flex-col items-center justify-center text-center">
        <h1 className="font-display text-6xl font-bold">{title}</h1>
        <p className="mt-2 text-cream-soft">{text}</p>
        <Link to="/" className="btn-red mt-8 max-w-xs">
          חזרה למסך הבית
        </Link>
      </div>
    </Shell>
  );
}

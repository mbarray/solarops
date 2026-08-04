import { cn } from "@/lib/utils";

/** Exact Albarray Consulting logo asset — do not restyle the mark. */
const LOGO_SRC = "/brand/albarray-consulting.png";
const INTRINSIC = { width: 953, height: 333 };

export function AlbarrayLogo({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const width =
    size === "lg" ? 260 : size === "sm" ? 160 : 200;
  const height = Math.round((width * INTRINSIC.height) / INTRINSIC.width);

  return (
    <div
      className={cn(
        "inline-flex items-center justify-center rounded-lg bg-white p-2 ring-1 ring-slate-200/70",
        className,
      )}
    >
      {/* Native img so the file ships as-is (no optimizer redraw). */}
      <img
        src={LOGO_SRC}
        alt="Albarray Consulting"
        width={width}
        height={height}
        className="h-auto w-full max-w-full object-contain"
        decoding="async"
      />
    </div>
  );
}

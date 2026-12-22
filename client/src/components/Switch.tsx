import clsx from "clsx";

/** On/off setting with its label and explanation. The whole row is the control. */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="focus-ring flex w-full items-start justify-between gap-4 rounded-sm text-left disabled:opacity-60"
    >
      <span>
        <span className="block text-sm font-medium text-ink-900">{label}</span>
        {description && <span className="mt-1 block text-xs text-ink-500">{description}</span>}
      </span>
      <span
        className={clsx(
          "mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors",
          checked ? "bg-accent-600" : "bg-border-strong"
        )}
        aria-hidden="true"
      >
        <span className={clsx("h-5 w-5 rounded-full bg-white transition-transform", checked && "translate-x-5")} />
      </span>
    </button>
  );
}

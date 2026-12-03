import { splitProps, type JSX } from "solid-js";

export interface ButtonProps extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary";
}

export function Button(props: ButtonProps) {
  const [local, rest] = splitProps(props, ["variant", "class", "children"]);
  const variantClass = () =>
    local.variant === "secondary"
      ? "bg-stone-200 text-stone-900 hover:bg-stone-300"
      : "bg-stone-900 text-white hover:bg-stone-800";

  return (
    <button
      {...rest}
      class={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${variantClass()} ${local.class ?? ""}`}
    >
      {local.children}
    </button>
  );
}

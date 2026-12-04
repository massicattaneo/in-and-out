import { splitProps, type JSX } from "solid-js";

export interface ButtonProps extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "brand" | "outline" | "ghost";
}

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary: "bg-[#111111] text-[#eeeeee] hover:bg-black",
  secondary: "bg-[#eeeeee] text-[#111111] hover:bg-stone-300",
  brand: "bg-[#56ab29] text-white hover:bg-[#36671b] shadow-sm",
  outline:
    "border border-[#111111]/20 bg-white text-[#111111] hover:border-[#111111]/45 hover:bg-stone-50",
  ghost: "bg-transparent text-[#111111] hover:bg-black/5",
};

export function Button(props: ButtonProps) {
  const [local, rest] = splitProps(props, ["variant", "class", "children"]);
  const variantClass = () => variantClasses[local.variant ?? "primary"];

  return (
    <button
      {...rest}
      class={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition-all duration-200 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${variantClass()} ${local.class ?? ""}`}
    >
      {local.children}
    </button>
  );
}

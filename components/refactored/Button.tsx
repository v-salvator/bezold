import styles from "./Button.module.css";
import { cn } from "@/lib/utils";

export type ButtonVariant = "default" | "mus" | "ghost" | "sage" | "ink";

export default function Button({
  variant = "default",
  size = "md",
  type = "button",
  children,
  className,
  disabled,
  onClick,
}: {
  variant?: ButtonVariant;
  size?: "md" | "sm" | "lg";
  type?: "button" | "submit" | "reset";
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const variantCls = variant === "default" ? "" : styles[variant];
  const sizeCls = styles[size];
  return (
    <button
      className={cn(styles.btn, variantCls, sizeCls, className)}
      type={type}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

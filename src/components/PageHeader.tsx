import type { ReactNode } from "react";

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: string;
  rightWidgets?: ReactNode;
}

/** En-tête de page sobre (fond uni, sans animation). */
export const PageHeader = ({ title, subtitle, rightWidgets }: PageHeaderProps) => (
  <header className="w-full max-w-[1300px] mx-auto mb-8 md:mb-12 rounded-3xl bg-[#111111] text-white px-8 py-10 md:px-12 md:py-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
    <div className="space-y-2 max-w-xl">
      <h1 className="text-4xl md:text-5xl font-light tracking-tighter">{title}</h1>
      {subtitle && <p className="text-white/70 font-medium text-sm tracking-wide">{subtitle}</p>}
    </div>
    {rightWidgets && (
      <div className="flex flex-wrap items-center justify-end gap-4">{rightWidgets}</div>
    )}
  </header>
);

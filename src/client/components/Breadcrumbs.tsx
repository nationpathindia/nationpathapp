import React from "react";
import { useApp } from "../context/AppContext";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items, className = "" }: { items: BreadcrumbItem[]; className?: string }) {
  const { navigate } = useApp();
  if (!items || items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[#5f6368]">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={idx} className="flex items-center gap-1.5">
              {idx > 0 && <span aria-hidden="true" className="text-[#9ca3af]">/</span>}
              {item.href && !isLast ? (
                <a
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.href!);
                  }}
                  className="font-semibold text-[#EA661B] uppercase tracking-wider hover:underline focus:outline-none focus:ring-2 focus:ring-[#163C80] focus:ring-offset-1 rounded"
                >
                  {item.label}
                </a>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={isLast ? "font-medium text-[#163C80] truncate max-w-[200px] sm:max-w-none" : "text-[#5f6368]"}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default Breadcrumbs;

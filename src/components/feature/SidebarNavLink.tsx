import { Link } from 'react-router-dom';

export interface SidebarNavLinkProps {
  href: string;
  icon: string;
  label: string;
  isActive: boolean;
  onClick?: () => void;
  helpKey?: string;
  /** Indented, slightly smaller treatment used for sub-page links. */
  sub?: boolean;
  /** Tighter row used by the couple's compact sidebar. */
  compact?: boolean;
  /** Set false to keep a row out of the tab order (collapsed groups). */
  focusable?: boolean;
}

/**
 * A single sidebar row. Sub-page rows keep the same look but sit indented
 * beneath their parent link.
 */
export default function SidebarNavLink({
  href,
  icon,
  label,
  isActive,
  onClick,
  helpKey,
  sub = false,
  compact = false,
  focusable = true,
}: SidebarNavLinkProps) {
  const sizing = compact
    ? sub
      ? 'ml-5 py-1.5 text-[13px]'
      : 'py-1.5 text-sm'
    : sub
      ? 'ml-5 py-2 text-[13px]'
      : 'py-2.5 text-sm';

  return (
    <Link
      to={href}
      data-help={helpKey}
      onClick={onClick}
      tabIndex={focusable ? undefined : -1}
      className={`flex items-center gap-3 px-3 rounded-md font-label transition-colors cursor-pointer whitespace-nowrap ${sizing} ${
        isActive
          ? 'bg-primary-100 text-primary-700 font-medium'
          : 'text-foreground-600 hover:bg-background-100 hover:text-foreground-900'
      }`}
    >
      <i
        className={`${icon} w-5 text-center ${sub ? 'text-sm' : 'text-base'} ${
          isActive ? 'text-primary-600' : 'text-primary-400'
        }`}
      />
      {label}
    </Link>
  );
}
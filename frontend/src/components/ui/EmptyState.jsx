import { isValidElement } from 'react';
import Link from 'next/link';
import Button from './Button';

export default function EmptyState({ icon, title, description, action }) {
  const renderedIcon = isValidElement(icon)
    ? icon
    : typeof icon === 'function' || (icon && typeof icon === 'object' && icon.$$typeof)
      ? (() => {
          const IconComponent = icon;
          return <IconComponent className="h-5 w-5" />;
        })()
      : null;

  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-14">
      {renderedIcon && (
        <div className="w-11 h-11 flex items-center justify-center rounded-lg bg-muted text-muted-foreground mb-3.5">
          {renderedIcon}
        </div>
      )}

      <h3 className="text-sm font-semibold text-foreground">{title}</h3>

      {description && (
        <p className="mt-1 text-sm text-muted-foreground max-w-sm">{description}</p>
      )}

      {action && (
        isValidElement(action) ? (
          <div className="mt-4">{action}</div>
        ) : action.href && action.label ? (
          <Button asChild size="sm" className="mt-4">
            <Link href={action.href}>{action.label}</Link>
          </Button>
        ) : null
      )}
    </div>
  );
}

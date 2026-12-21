import * as React from 'react';
import { cn } from '../../lib/utils.js';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'destructive' | 'warning';
}

const alertVariants: Record<NonNullable<AlertProps['variant']>, string> = {
  default: 'border-zinc-700 bg-zinc-900 text-zinc-200',
  destructive: 'border-red-500/40 bg-red-950/40 text-red-200',
  warning: 'border-amber-500/40 bg-amber-950/40 text-amber-200',
};

export function Alert({
  className,
  variant = 'default',
  ...props
}: AlertProps): React.ReactElement {
  return (
    <div
      role="alert"
      className={cn(
        'relative w-full rounded-lg border p-4 text-sm',
        alertVariants[variant],
        className
      )}
      {...props}
    />
  );
}

export function AlertTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>): React.ReactElement {
  return (
    <h5
      className={cn('mb-1 font-medium leading-none tracking-tight', className)}
      {...props}
    />
  );
}

export function AlertDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>): React.ReactElement {
  return (
    <div className={cn('text-sm opacity-90', className)} {...props} />
  );
}

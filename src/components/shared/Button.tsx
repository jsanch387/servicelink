import Link from 'next/link';
import React from 'react';

interface ButtonProps {
  children: React.ReactNode;
  variant?:
    | 'primary'
    | 'secondary'
    | 'solid'
    | 'muted'
    | 'outline'
    | 'ghost'
    | 'inverse'
    | 'danger'
    | 'success'
    | 'warning';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  /** Associate submit/reset button with a form by id (native form attribute). */
  form?: string;
  href?: string;
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
  'aria-label'?: string;
  title?: string;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'sm',
  className = '',
  onClick,
  disabled = false,
  type = 'button',
  form,
  href,
  loading = false,
  icon,
  iconPosition = 'left',
  fullWidth = false,
  'aria-label': ariaLabel,
  title,
}) => {
  // Modern rectangular rounded buttons — consistent across the app
  const baseClasses =
    'inline-flex items-center justify-center gap-1.5 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f0f0f] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer select-none';

  const variantClasses = {
    primary:
      'bg-white text-black font-medium hover:bg-gray-100 focus-visible:ring-white/40',
    secondary:
      'bg-[#2c2c2c] text-white font-medium shadow-[0_0_0_1px_rgba(255,255,255,0.28)] hover:bg-[#343434] hover:shadow-[0_0_0_1px_rgba(255,255,255,0.38)] focus-visible:ring-white/40',
    solid:
      'bg-white text-black font-semibold hover:bg-gray-100 focus-visible:ring-white/40',
    muted:
      'bg-[#2A2A2A] text-white font-semibold hover:bg-[#333333] focus-visible:ring-white/40',
    outline:
      'border border-white/20 text-white font-medium bg-transparent hover:bg-white/10 hover:border-white/30 focus-visible:ring-white/40',
    ghost:
      'text-gray-300 font-medium hover:text-white hover:bg-white/5 focus-visible:ring-neutral-500',
    inverse:
      'bg-white text-black font-medium hover:bg-gray-100 focus-visible:ring-white/40',
    danger:
      'border border-red-400/30 bg-red-500/12 text-red-200 font-medium hover:bg-red-500/18 hover:border-red-400/45 focus-visible:ring-red-400/40 backdrop-blur-sm',
    success:
      'bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-sm focus-visible:ring-emerald-500',
    warning:
      'bg-amber-500 hover:bg-amber-600 text-black font-medium shadow-sm focus-visible:ring-amber-500',
  };

  // `sm` is the standard control. `md` and `lg` stay for marketing and standout actions.
  const sizeClasses = {
    xs: 'h-7 min-h-7 rounded-lg px-2.5 text-sm',
    sm: 'h-9 min-h-9 rounded-lg px-3.5 text-sm',
    md: 'min-h-[48px] rounded-[10px] px-5 py-2.5 text-sm',
    lg: 'min-h-[52px] rounded-[10px] px-6 py-3.5 text-base',
  };

  const iconSizeClasses = {
    xs: 'h-3.5 w-3.5',
    sm: 'h-4 w-4',
    md: 'h-4 w-4',
    lg: 'h-5 w-5',
  };

  const classes = `${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${fullWidth ? 'w-full' : ''} ${className}`;

  const isDisabled = disabled || loading;

  const content = (
    <span className="flex items-center justify-center gap-2">
      {loading && (
        <div
          className={`animate-spin rounded-full border-b-2 border-current ${iconSizeClasses[size]}`}
        />
      )}
      {!loading && icon && iconPosition === 'left' && (
        <span className="inline-flex items-center justify-center">{icon}</span>
      )}
      {children}
      {!loading && icon && iconPosition === 'right' && (
        <span className="inline-flex items-center justify-center">{icon}</span>
      )}
    </span>
  );

  if (href && !isDisabled) {
    return (
      <Link
        href={href}
        className={classes}
        onClick={onClick}
        aria-label={ariaLabel}
        title={title}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type={type}
      form={form}
      className={classes}
      onClick={onClick}
      disabled={isDisabled}
      aria-label={ariaLabel}
      title={title}
    >
      {content}
    </button>
  );
};

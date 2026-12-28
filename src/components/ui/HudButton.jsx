import React from 'react'
import { AppIcon } from './AppIcon'

export function HudButton({
  variant = 'default',
  size = 'sm',
  icon,
  children,
  className = '',
  type = 'button',
  ...rest
}) {
  return (
    <button type={type} className={`hbtn ${variant} ${size} ${className}`} {...rest}>
      {icon && <AppIcon name={icon} size={size === 'xs' ? 11 : 13} />}
      {children}
    </button>
  )
}

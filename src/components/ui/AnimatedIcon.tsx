'use client';

import type { LucideIcon } from 'lucide-react';
import React from 'react';

interface AnimatedIconProps {
  icon?: LucideIcon;
  children?: React.ReactNode;
  size?: number;
  className?: string;
  animationType?: 'hover-bounce' | 'hover-pulse' | 'rotate' | 'scale' | 'none';
  strokeWidth?: number;
  color?: string;
}

export default function AnimatedIcon({
  icon: Icon,
  children,
  size = 24,
  className = '',
  animationType = 'hover-bounce',
  strokeWidth = 2,
  color = 'currentColor'
}: AnimatedIconProps) {

  return <span className={`icon-motion ${animationType} ${className}`}>
    {Icon ? <Icon size={size} strokeWidth={strokeWidth} color={color} /> : children}
  </span>;
}

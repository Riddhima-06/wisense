import React from 'react'
import { cn } from '@/lib/utils'

export function WiSenseLogo({
  size = 'md',
  showTagline = false,
  className,
}: {
  size?: 'sm' | 'md' | 'lg'
  showTagline?: boolean
  className?: string
}) {
  const iconSize = size === 'sm' ? 28 : size === 'lg' ? 40 : 32
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className="relative flex items-center justify-center rounded-xl bg-gradient-to-br from-ws-accent/20 via-ws-cyan/15 to-transparent border border-ws-accent/35 p-1.5 shadow-glow"
        style={{ width: iconSize + 6, height: iconSize + 6 }}
      >
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M6 15.5C9.5 11.2 13.6 9 18 9C22.4 9 26.5 11.2 30 15.5"
            stroke="#3B82F6"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d="M10 19.5C12.3 16.7 15 15.2 18 15.2C21 15.2 23.7 16.7 26 19.5"
            stroke="#06B6D4"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M7 25.5L11.5 25.5L14 21L17.2 28.5L20.5 20L23.2 25.5L29 25.5"
            stroke="#F8FAFC"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="18" r="1.7" fill="#06B6D4" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="flex items-center gap-1">
          <span
            className={cn(
              'font-bold tracking-tight text-ws-text',
              size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg'
            )}
          >
            Wi<span className="text-ws-cyan">Sense</span>
          </span>
        </div>
        {showTagline && (
          <p className="text-[11px] text-ws-muted tracking-wide">Intelligence Beyond Vision</p>
        )}
      </div>
    </div>
  )
}

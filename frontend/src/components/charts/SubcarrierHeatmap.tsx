import React, { useMemo } from 'react'

/**
 * Renders a 2D heatmap of CSI amplitude variation across time steps (columns)
 * and OFDM subcarriers (rows).
 */
export function SubcarrierHeatmap({
  matrix,
  title = 'Subcarrier Variation Heatmap',
}: {
  matrix: number[][] // [timeStep][subcarrier]
  title?: string
}) {
  const { minVal, maxVal, subcarriers, timeSteps } = useMemo(() => {
    if (!matrix.length || !matrix[0]?.length) {
      return { minVal: 0, maxVal: 1, subcarriers: 0, timeSteps: 0 }
    }
    let mn = Infinity
    let mx = -Infinity
    for (const row of matrix) {
      for (const v of row) {
        if (v < mn) mn = v
        if (v > mx) mx = v
      }
    }
    if (mn === mx) mx = mn + 1
    return {
      minVal: mn,
      maxVal: mx,
      timeSteps: matrix.length,
      subcarriers: matrix[0].length,
    }
  }, [matrix])

  const valueToColor = (v: number) => {
    const norm = Math.max(0, Math.min(1, (v - minVal) / (maxVal - minVal)))
    // Deep navy -> electric blue -> cyan -> bright emerald/amber
    const r = Math.round(12 + norm * 40 + Math.max(0, norm - 0.7) * 450)
    const g = Math.round(25 + norm * 195)
    const b = Math.round(58 + (1 - Math.abs(norm - 0.45)) * 185)
    return `rgb(${Math.min(255, r)}, ${Math.min(255, g)}, ${Math.min(255, b)})`
  }

  if (!timeSteps || !subcarriers) {
    return (
      <div className="h-44 flex items-center justify-center rounded-lg border border-dashed border-ws-border text-xs text-ws-muted">
        No subcarrier matrix frames received yet.
      </div>
    )
  }

  // Subsample rows/cols for crisp SVG rendering
  const maxCols = 48
  const maxRows = 24
  const colStep = Math.max(1, Math.floor(timeSteps / maxCols))
  const rowStep = Math.max(1, Math.floor(subcarriers / maxRows))
  const cols: number[] = []
  for (let c = 0; c < timeSteps; c += colStep) cols.push(c)
  const rows: number[] = []
  for (let r = 0; r < subcarriers; r += rowStep) rows.push(r)

  const cellW = 100 / cols.length
  const cellH = 100 / rows.length

  return (
    <div>
      <div className="flex items-center justify-between text-xs text-ws-muted mb-2">
        <span>{title}</span>
        <span className="font-mono text-[11px]">
          {subcarriers} subcarriers × {timeSteps} frames
        </span>
      </div>
      <div className="rounded-lg overflow-hidden border border-ws-border bg-ws-bg">
        <svg viewBox="0 0 100 42" preserveAspectRatio="none" className="w-full h-44 block">
          {rows.map((rIdx, ri) =>
            cols.map((cIdx, ci) => (
              <rect
                key={`${ri}-${ci}`}
                x={ci * cellW}
                y={ri * (42 / rows.length)}
                width={cellW + 0.15}
                height={42 / rows.length + 0.15}
                fill={valueToColor(matrix[cIdx][rIdx])}
              />
            ))
          )}
        </svg>
      </div>
      <div className="flex items-center justify-between text-[10px] font-mono text-ws-muted mt-1.5">
        <span>Min: {minVal.toFixed(2)}</span>
        <div className="h-1.5 w-32 rounded-full bg-gradient-to-r from-[#0c193a] via-[#2563eb] via-[#06b6d4] to-[#facc15]" />
        <span>Max: {maxVal.toFixed(2)}</span>
      </div>
    </div>
  )
}

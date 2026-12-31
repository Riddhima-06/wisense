import React from 'react'

export function ConfusionMatrix({
  matrix,
  classes,
}: {
  matrix: number[][]
  classes: string[]
}) {
  if (!matrix?.length || !classes?.length) {
    return (
      <div className="text-xs text-ws-muted py-6 text-center">
        No confusion matrix available.
      </div>
    )
  }

  const maxVal = Math.max(1, ...matrix.flat())

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            <th className="p-2 text-left text-[11px] text-ws-muted font-medium border-b border-ws-border">
              True \ Pred
            </th>
            {classes.map((cls) => (
              <th
                key={cls}
                className="p-2 text-center text-[11px] font-semibold text-ws-text border-b border-ws-border whitespace-nowrap"
              >
                {cls}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, rIdx) => (
            <tr key={classes[rIdx] || rIdx}>
              <td className="p-2 font-semibold text-ws-text border-r border-ws-border whitespace-nowrap">
                {classes[rIdx]}
              </td>
              {row.map((val, cIdx) => {
                const intensity = val / maxVal
                const isDiag = rIdx === cIdx
                const bg = isDiag
                  ? `rgba(6, 182, 212, ${0.12 + intensity * 0.68})`
                  : val > 0
                    ? `rgba(239, 68, 68, ${0.12 + intensity * 0.55})`
                    : 'rgba(15, 23, 42, 0.45)'
                return (
                  <td
                    key={cIdx}
                    className="p-2.5 text-center font-mono border border-ws-border/40"
                    style={{ backgroundColor: bg }}
                  >
                    <span className={val > 0 ? 'text-white font-semibold' : 'text-ws-muted/60'}>
                      {val}
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

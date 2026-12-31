import React from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'

export interface SignalSeries {
  key: string
  name: string
  color: string
  dashed?: boolean
}

export function SignalChart({
  data,
  series,
  height = 260,
  xKey = 't',
  xLabel,
  yLabel,
}: {
  data: Array<Record<string, number | string>>
  series: SignalSeries[]
  height?: number
  xKey?: string
  xLabel?: string
  yLabel?: string
}) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1E2D44" />
          <XAxis
            dataKey={xKey}
            stroke="#94A3B8"
            tick={{ fontSize: 11, fill: '#94A3B8' }}
            label={
              xLabel
                ? { value: xLabel, position: 'insideBottom', offset: -4, fill: '#94A3B8', fontSize: 11 }
                : undefined
            }
          />
          <YAxis
            stroke="#94A3B8"
            tick={{ fontSize: 11, fill: '#94A3B8' }}
            width={48}
            label={
              yLabel
                ? { value: yLabel, angle: -90, position: 'insideLeft', fill: '#94A3B8', fontSize: 11 }
                : undefined
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#101827',
              borderColor: '#1E2D44',
              borderRadius: '0.65rem',
              fontSize: '12px',
              color: '#F8FAFC',
            }}
          />
          <Legend wrapperStyle={{ fontSize: '11px', color: '#94A3B8' }} />
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
              strokeDasharray={s.dashed ? '5 4' : undefined}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

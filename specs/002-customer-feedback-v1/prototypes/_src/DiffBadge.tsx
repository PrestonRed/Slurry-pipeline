import React from 'react'
import { Tooltip } from 'svs-react-ui'

interface DiffPillProps {
  show: boolean
  kind: 'added' | 'changed' | 'removed'
  label: string
  refCode: string
  was: string
  now: string
}

export const DiffPill: React.FC<DiffPillProps> = ({ show, kind, label, refCode, was, now }) => {
  if (!show) return null
  return (
    <Tooltip
      placement="top"
      autoPosition
      appendToBody
      title={`${label} (${refCode})`}
      content={
        <div className="field-stack" style={{ gap: 4, maxWidth: 280 }}>
          <span>
            <b>Было (v1):</b> {was}
          </span>
          <span>
            <b>Стало (v2):</b> {now}
          </span>
        </div>
      }
    >
      <span className={`diff-pill diff-pill--${kind}`}>
        {label} · {refCode}
      </span>
    </Tooltip>
  )
}

interface DiffBoxProps {
  show: boolean
  kind: 'added' | 'changed'
  badgeLabel: string
  refCode: string
  was: string
  now: string
  children: React.ReactNode
  style?: React.CSSProperties
}

export const DiffBox: React.FC<DiffBoxProps> = ({
  show,
  kind,
  badgeLabel,
  refCode,
  was,
  now,
  children,
  style,
}) => {
  if (!show) return <div style={style}>{children}</div>
  return (
    <div className={`diff-wrap diff-wrap--${kind}`} style={style}>
      <div className="diff-wrap__bar">
        <DiffPill show={show} kind={kind} label={badgeLabel} refCode={refCode} was={was} now={now} />
      </div>
      <div className="diff-wrap__body">{children}</div>
    </div>
  )
}

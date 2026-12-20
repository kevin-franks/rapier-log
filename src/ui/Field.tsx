import { useId, type ReactNode } from 'react'

interface FieldProps {
  label: string
  error?: string
  hint?: ReactNode
  /** Render prop: receives the ids so the input is labeled and linked to its error. */
  children: (ids: { id: string; describedBy?: string }) => ReactNode
}

/** A labeled form field with an optional validation message. */
export function Field({ label, error, hint, children }: FieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy: error ? errorId : undefined })}
      {hint && <div className="hint">{hint}</div>}
      {error && (
        <p id={errorId} className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

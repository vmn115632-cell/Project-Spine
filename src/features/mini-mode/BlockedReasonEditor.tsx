interface BlockedReasonEditorProps {
  value: string
  disabled: boolean
  onChange: (value: string) => void
}

export function BlockedReasonEditor({
  value,
  disabled,
  onChange
}: BlockedReasonEditorProps): React.JSX.Element {
  return (
    <label className="mini-blocked-reason">
      <span>阻塞原因</span>
      <input value={value} disabled={disabled} maxLength={500}
        placeholder="简短说明当前阻塞"
        onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

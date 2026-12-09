interface MiniCurrentPathProps {
  label: string | null
}

export function MiniCurrentPath({ label }: MiniCurrentPathProps): React.JSX.Element {
  return (
    <p className="mini-current-path" title={label ?? undefined}>
      <span>当前：</span>
      <strong>{label ?? '尚未设置'}</strong>
    </p>
  )
}

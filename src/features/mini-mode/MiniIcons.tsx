interface MiniDisclosureGlyphProps {
  expanded: boolean
}

export function MiniDoneGlyph(): React.JSX.Element {
  return (
    <svg className="mini-done-glyph" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M2.1 6.2 4.8 8.6 9.9 3.3" />
    </svg>
  )
}

export function MiniDisclosureGlyph({ expanded }: MiniDisclosureGlyphProps): React.JSX.Element {
  return (
    <svg className={`mini-disclosure-glyph${expanded ? ' is-expanded' : ''}`}
      viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="m4 2.5 3.5 3.5L4 9.5" />
    </svg>
  )
}

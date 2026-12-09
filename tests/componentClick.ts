import { Children, isValidElement, type MouseEvent, type ReactNode } from 'react'

// Exercise the actual leaf component event handlers without a browser dependency.
export function clickComponentButton(tree: ReactNode, className: string): void {
  let clicked = false
  const visit = (nodes: ReactNode): void => {
    Children.forEach(nodes, (node) => {
      if (!isValidElement<{ className?: string; onClick?: (event: MouseEvent<HTMLButtonElement>) => void; children?: ReactNode }>(node)) return
      if (node.type === 'button' && node.props.className?.split(' ').includes(className)) {
        node.props.onClick?.({ stopPropagation: () => undefined } as MouseEvent<HTMLButtonElement>)
        clicked = true
      } else if (!clicked) visit(node.props.children)
    })
  }
  visit(tree)
  if (!clicked) throw new Error(`Button not found: ${className}`)
}

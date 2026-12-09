import type { TreeItem } from './treeModel'

interface NodePathProps {
  path: TreeItem[]
}

export function NodePath({ path }: NodePathProps): React.JSX.Element {
  return (
    <nav className="selected-node-path" aria-label="当前选择节点路径">
      <span className="selected-node-path__label">已选节点</span>
      <ol>
        {path.map((item, index) => (
          <li key={item.id} aria-current={index === path.length - 1 ? 'location' : undefined}>
            {index > 0 && <span aria-hidden="true">/</span>}
            <span>{item.title}</span>
          </li>
        ))}
      </ol>
    </nav>
  )
}

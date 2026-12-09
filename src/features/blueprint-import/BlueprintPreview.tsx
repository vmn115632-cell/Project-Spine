import type {
  BlueprintValidationResult,
  ProjectBlueprintNodeV01
} from '../../models/blueprint'

function PreviewNode({ node }: { node: ProjectBlueprintNodeV01 }): React.JSX.Element {
  return (
    <li>
      <span>{node.title}</span>
      {node.children.length > 0 && (
        <ul>{node.children.map((child, index) => <PreviewNode key={child.id ?? `${child.title}-${index}`} node={child} />)}</ul>
      )}
    </li>
  )
}

export function BlueprintPreview({ result }: { result: BlueprintValidationResult }): React.JSX.Element {
  const sourceParsed = !result.errors.some((issue) => issue.code === 'JSON_PARSE_ERROR')
  const hierarchyValid = !result.errors.some((issue) =>
    ['HIERARCHY_INVALID', 'LEAF_CHILDREN_FORBIDDEN', 'DEPTH_LIMIT'].includes(issue.code)
  )
  const typesValid = !result.errors.some((issue) => issue.code === 'NODE_TYPE_INVALID')

  return (
    <section className="blueprint-preview" aria-label="导入预览">
      <div className="blueprint-validation">
        <h3>校验结果</h3>
        {result.errors.length > 0 && (
          <ul className="blueprint-issues" aria-label="导入错误">
            {result.errors.map((issue, index) => (
              <li key={`${issue.code}-${issue.path}-${index}`}><code>{issue.path}</code> {issue.message}</li>
            ))}
          </ul>
        )}
        <ul className="blueprint-validation__summary">
          <li className={result.errors.length === 0 ? 'is-valid' : 'is-error'}>
            <span aria-hidden="true">{result.errors.length === 0 ? '✓' : '!'}</span>
            {result.stats.nodeCount} 个节点
          </li>
          {sourceParsed && (
            <li className={hierarchyValid ? 'is-valid' : 'is-error'}>
              <span aria-hidden="true">{hierarchyValid ? '✓' : '!'}</span>
              层级{hierarchyValid ? '合法' : '存在错误'}
            </li>
          )}
          {sourceParsed && (
            <li className={typesValid ? 'is-valid' : 'is-error'}>
              <span aria-hidden="true">{typesValid ? '✓' : '!'}</span>
              节点类型{typesValid ? '合法' : '存在错误'}
            </li>
          )}
          {result.stats.missingGoalCount > 0 && (
            <li className="is-warning"><span aria-hidden="true">!</span>{result.stats.missingGoalCount} 个节点缺少目标</li>
          )}
        </ul>
        {result.warnings.length > 0 && (
          <ul className="blueprint-issues blueprint-issues--warning" aria-label="导入警告">
            {result.warnings.map((issue, index) => (
              <li key={`${issue.code}-${issue.path}-${index}`}>{issue.message}</li>
            ))}
          </ul>
        )}
      </div>

      {result.blueprint && (
        <div className="blueprint-tree-preview">
          <div className="blueprint-tree-preview__heading">
            <div>
              <span>新项目</span>
              <h3>{result.blueprint.project.name}</h3>
            </div>
            <dl>
              <div><dt>阶段</dt><dd>{result.stats.phaseCount}</dd></div>
              <div><dt>最大层级</dt><dd>{result.stats.maxDepth}</dd></div>
            </dl>
          </div>
          {result.blueprint.project.description && <p>{result.blueprint.project.description}</p>}
          <ul className="blueprint-preview-tree">
            {result.blueprint.nodes.map((node, index) => (
              <PreviewNode key={node.id ?? `${node.title}-${index}`} node={node} />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

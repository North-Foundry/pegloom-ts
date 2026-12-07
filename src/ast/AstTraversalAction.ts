/**
 * Actions a visitor can return to control traversal after visiting a node.
 */
export enum AstTraversalAction {
  /**
   * Continues traversal and includes the current node's children.
   */
  Continue = 'Continue',

  /**
   * Skips the current node's descendants and continues with the remaining nodes.
   */
  SkipChildren = 'SkipChildren',

  /**
   * Ends the entire traversal immediately.
   */
  Stop = 'Stop',
}

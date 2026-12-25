/**
 * `path` as the report shows it, with the home folder as `~`. A path with the
 * home folder in its middle stays as it is.
 * @param {string} path an absolute path
 * @param {string} home the home folder's absolute path
 * @returns {string} the path, starting with `~` when it is in the home folder
 */
export function shownPath(path, home) {
  return path === home || path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}

/**
 * Runs `audit` on macOS only. On another system it prints one line instead and
 * sets the exit code to 1, because the audit reads macOS folders and runs
 * macOS tools, and the first of them would fail with a stack trace.
 * @param {string} script the script's file name, for the line, such as `disk-audit.mjs`
 * @param {() => void} audit the script's work
 */
export function runOnMacOSOnly(script, audit) {
  if (process.platform === "darwin") {
    audit();

    return;
  }

  console.error(`${script} works only on macOS, and this system is ${process.platform}.`);
  process.exitCode = 1;
}

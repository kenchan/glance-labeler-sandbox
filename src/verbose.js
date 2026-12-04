export function verbose(log) {
  // Print each line once.
  return (line) => log(line);
}

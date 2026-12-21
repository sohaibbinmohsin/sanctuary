/** Synchronous guard so a double click cannot start the same submit twice. */
export function createSubmitLock() {
  let locked = false
  return {
    tryAcquire(): boolean {
      if (locked) return false
      locked = true
      return true
    },
    release(): void {
      locked = false
    },
  }
}

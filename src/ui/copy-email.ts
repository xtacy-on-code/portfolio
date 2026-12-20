/**
 * The Copy email button next to the address. Clipboard access only works from a click,
 * and can be refused (some embeds block it), so the button says what happened and the
 * address stays on screen as text either way.
 */
export function setupCopyEmail() {
  document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((button) => {
    const label = button.textContent ?? 'Copy email'
    let timer = 0
    button.addEventListener('click', async () => {
      let ok = false
      try {
        await navigator.clipboard.writeText(button.dataset.copy ?? '')
        ok = true
      } catch {
        ok = false
      }
      button.textContent = ok ? 'Copied' : 'Copy failed: select the address'
      clearTimeout(timer)
      timer = window.setTimeout(() => (button.textContent = label), 2200)
    })
  })
}

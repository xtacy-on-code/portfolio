import type Lenis from 'lenis'

/**
 * Case studies open in a side sheet (a native <dialog>, so focus is trapped and Esc
 * works) without leaving the page. Each one has a deep link: #work-<slug>.
 */
export function setupCaseStudies({ lenis }: { lenis: Lenis | null }) {
  const dialog = document.querySelector<HTMLDialogElement>('[data-case-dialog]')
  if (!dialog) return
  const sheet = dialog.querySelector<HTMLElement>('.case-sheet')!
  const articles = [...dialog.querySelectorAll<HTMLElement>('[data-case-article]')]
  let opener: HTMLElement | null = null
  let closing = 0

  const slugFromHash = () => (location.hash.startsWith('#work-') ? location.hash.slice(6) : '')

  function open(slug: string, from?: HTMLElement | null) {
    const article = articles.find((a) => a.dataset.caseArticle === slug)
    if (!article || !dialog) return
    window.clearTimeout(closing)
    for (const a of articles) a.hidden = a !== article
    opener = from ?? (document.activeElement as HTMLElement | null)
    dialog.classList.remove('is-closing')
    if (!dialog.open) dialog.showModal()
    sheet.scrollTop = 0
    requestAnimationFrame(() => dialog.classList.add('is-open'))
    lenis?.stop()
    if (slugFromHash() !== slug) history.pushState(null, '', `#work-${slug}`)
  }

  function close() {
    if (!dialog?.open) return
    dialog.classList.add('is-closing')
    dialog.classList.remove('is-open')
    const done = () => {
      dialog.close()
      dialog.classList.remove('is-closing')
      lenis?.start()
      opener?.focus({ preventScroll: true })
    }
    closing = window.setTimeout(done, 260)
    if (slugFromHash()) history.replaceState(null, '', '#work')
  }

  document.addEventListener(
    'click',
    (e) => {
      const link = (e.target as Element).closest<HTMLElement>('[data-case]')
      if (!link) return
      e.preventDefault()
      e.stopPropagation()
      open(link.dataset.case!, link)
    },
    true,
  )
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close() // the backdrop
  })
  dialog.querySelector('[data-case-close]')?.addEventListener('click', close)
  window.addEventListener('hashchange', () => {
    const slug = slugFromHash()
    if (slug) open(slug)
    else close()
  })
}

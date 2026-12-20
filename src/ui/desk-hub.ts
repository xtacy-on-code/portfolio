import type { HubObject } from '../engine/scenes/desk'

interface DeskPicker {
  pick(x: number, y: number): HubObject | null
  setHovered(name: HubObject | null): void
}

const IGNORE = 'a, button, input, textarea, select, dialog, [data-ruler], .hud, p, h1, h2, h3, li, dt, dd'

/**
 * Makes the objects on the desk clickable: the laptop opens the work, the notebook the
 * about text, the phone the contact. The canvas sits behind the page, so this listens on
 * the window and asks the desk scene what is under the pointer. The same three places are
 * also plain links in the page ("On the desk"), which is what keyboards and screen
 * readers use; hovering those links lights up the matching object.
 */
export function setupDeskHub(getDesk: () => DeskPicker | null) {
  const tag = document.querySelector<HTMLElement>('[data-hub-tag]')
  const links = new Map<HubObject, HTMLAnchorElement>()
  document.querySelectorAll<HTMLAnchorElement>('[data-hub]').forEach((a) => links.set(a.dataset.hub as HubObject, a))
  let current: HubObject | null = null
  let fromLink: HubObject | null = null

  const show = (name: HubObject | null, x = 0, y = 0) => {
    current = name
    getDesk()?.setHovered(fromLink ?? name)
    document.documentElement.classList.toggle('is-over-object', !!name)
    if (!tag) return
    if (!name) {
      tag.hidden = true
      return
    }
    const link = links.get(name)
    tag.textContent = link ? `${link.querySelector('span')?.textContent ?? name} · ${link.lastChild?.textContent ?? ''}` : name
    tag.hidden = false
    tag.style.transform = `translate(${Math.round(x + 16)}px, ${Math.round(y + 18)}px)`
  }

  const hitAt = (e: PointerEvent | MouseEvent): HubObject | null => {
    const desk = getDesk()
    if (!desk) return null
    const target = e.target as Element | null
    if (target?.closest(IGNORE)) return null
    const x = (e.clientX / window.innerWidth) * 2 - 1
    const y = -((e.clientY / window.innerHeight) * 2 - 1)
    return desk.pick(x, y)
  }

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return
      show(hitAt(e), e.clientX, e.clientY)
    },
    { passive: true },
  )
  // Scrolling moves the desk under a still cursor, so drop the hover until it moves again.
  window.addEventListener('scroll', () => current && show(null), { passive: true })
  window.addEventListener('wheel', () => current && show(null), { passive: true })

  window.addEventListener('click', (e) => {
    const name = hitAt(e)
    if (!name) return
    show(null)
    links.get(name)?.click()
  })

  for (const [name, a] of links) {
    a.addEventListener('pointerenter', () => {
      fromLink = name
      getDesk()?.setHovered(name)
    })
    a.addEventListener('pointerleave', () => {
      fromLink = null
      getDesk()?.setHovered(current)
    })
    a.addEventListener('focus', () => getDesk()?.setHovered(name))
    a.addEventListener('blur', () => getDesk()?.setHovered(null))
  }
}

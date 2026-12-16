import { describe, t } from './locale'
import { createElement, type IconNode } from 'lucide'

export function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const el = document.createElement(tag)
  el.className = cls
  if (text) {
    el.textContent = t(text)
    el.dataset.caption = text
  }
  return el
}

export function icon(shape: IconNode) {
  return createElement(shape, { width: 16, height: 16, 'stroke-width': 1.7 })
}

export function button(label: string, shape: IconNode, action: () => void, show = false) {
  const el = node('button')
  el.append(icon(shape))
  if (show) {
    el.dataset.caption = label
    el.append(t(label))
  }
  describe(el,label)
  el.onclick = action
  return el
}

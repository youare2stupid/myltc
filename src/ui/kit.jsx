import { t } from "../lib/i18n.js"

export const toast = (text, variant = "success") =>
  window.PgToast?.show(text, { variant, duration: 2500 })

export function Confirm({ id, title, body, action, variant = "danger", onConfirm }) {
  return (
    <pg-modal id={id}>
      <div class="pg-modal">
        <header class="pg-modal__head"><h3 class="pg-modal__title">{title}</h3></header>
        <div class="pg-modal__body">{body}</div>
        <footer class="pg-modal__foot">
          <button class={`pg-btn pg-btn--${variant}`} onClick={() => { onConfirm(); window.PgUI?.close(id) }}>{action}</button>
          <button class="pg-btn pg-btn--outline" onClick={() => window.PgUI?.close(id)}>{t("common.cancel")}</button>
        </footer>
      </div>
    </pg-modal>
  )
}

export const openModal = id => window.PgUI?.open(id)

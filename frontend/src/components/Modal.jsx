import { useEffect, useRef } from 'react'

/** Janela modal acessível: Esc e clique fora fecham, foco vai para dentro. */
export function Modal({ title, onClose, children, wide }) {
  const box = useRef(null)
  // onClose costuma ser uma função nova a cada render: guardada numa ref, o foco não pula quando a tela redesenha.
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const prev = document.activeElement
    const first = box.current?.querySelector('input[type=radio]:checked, textarea, input, select, .btn.pri')
    first?.focus()
    const onKey = (e) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [])
  return (
    <div className="mback" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  )
}

export function ConfirmModal({ title, message, confirmLabel, danger, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p>{message}</p>
      <div className="mrow">
        <button type="button" className="btn" onClick={onClose}>Cancelar</button>
        <button
          type="button"
          className={'btn ' + (danger ? 'danger' : 'pri')}
          onClick={() => {
            onClose()
            onConfirm()
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

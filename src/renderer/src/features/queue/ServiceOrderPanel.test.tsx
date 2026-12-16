import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ServiceOrder } from '@shared/domain'
import { resetPeekModeForTests } from '@renderer/app/peek-mode'
import { ServiceOrderPanel } from './ServiceOrderPanel'

const NOW = Date.parse('2026-11-24T13:00:00Z')

function order(id: string): ServiceOrder {
  return {
    id,
    number: `MAT-${id}`,
    provisional: false,
    branchId: 'b',
    status: 'recebida',
    customer: { id: 'c', name: 'Cliente', phone: null },
    equipment: { id: 'e', label: 'Notebook', serialNumber: null },
    reportedDefect: 'Não liga',
    checklist: [],
    accessories: '',
    technician: null,
    dueAt: null,
    preAuthorizedCents: null,
    totalCents: null,
    warrantyReturn: null,
    readyAt: null,
    warrantyUntil: null,
    closedAt: null,
    createdAt: '2026-11-20T12:00:00Z',
    createdBy: 'Balcão',
    history: []
  }
}

beforeAll(() => {
  // O jsdom não implementa popover nem showModal.
  HTMLElement.prototype.hidePopover ??= () => {}
})

beforeEach(() => {
  localStorage.clear()
  resetPeekModeForTests()
})

function setup(siblings: { index: number; total: number } | null = null) {
  const onClose = vi.fn()
  const step = vi.fn()
  render(
    <ServiceOrderPanel
      order={order('1')}
      now={NOW}
      timeZone="America/Sao_Paulo"
      onClose={onClose}
      siblings={siblings ? { ...siblings, step } : null}
    />
  )
  return { onClose, step }
}

const frame = () => screen.getByLabelText('OS MAT-1')

describe('ServiceOrderPanel', () => {
  it('abre na lateral por padrão e fecha com Esc', () => {
    const { onClose } = setup()
    expect(frame().tagName).toBe('ASIDE')
    fireEvent.keyDown(frame(), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('troca para o centro pelo menu e guarda a escolha', async () => {
    setup()
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'No centro da tela', hidden: true }))
    expect(frame().tagName).toBe('DIALOG')
    expect(localStorage.getItem('bancada.osPeek')).toBe('center')
  })

  it('lembra o modo escolhido ao abrir de novo', () => {
    localStorage.setItem('bancada.osPeek', 'full')
    resetPeekModeForTests()
    setup()
    expect(frame().tagName).toBe('SECTION')
  })

  it('Ctrl Shift P passa por lateral, centro e tela cheia', () => {
    setup()
    fireEvent.keyDown(frame(), { key: 'P', ctrlKey: true, shiftKey: true })
    expect(frame().tagName).toBe('DIALOG')
    fireEvent.keyDown(frame(), { key: 'P', ctrlKey: true, shiftKey: true })
    expect(frame().tagName).toBe('SECTION')
    fireEvent.keyDown(frame(), { key: 'P', ctrlKey: true, shiftKey: true })
    expect(frame().tagName).toBe('ASIDE')
  })

  it('na lateral, as setas não trocam de OS', () => {
    const { step } = setup({ index: 1, total: 3 })
    fireEvent.keyDown(frame(), { key: 'ArrowDown' })
    expect(step).not.toHaveBeenCalled()
    expect(screen.queryByText(/2 de 3/)).toBeNull()
  })

  it('no centro, ↑/↓ trocam de OS e a posição aparece com a dica', () => {
    localStorage.setItem('bancada.osPeek', 'center')
    resetPeekModeForTests()
    const { step } = setup({ index: 1, total: 3 })
    fireEvent.keyDown(frame(), { key: 'ArrowDown' })
    fireEvent.keyDown(frame(), { key: 'ArrowUp' })
    expect(step.mock.calls).toEqual([[1], [-1]])
    expect(screen.getByText('2 de 3')).toBeTruthy()
    expect(screen.getByText(/para a OS anterior ou a próxima/)).toBeTruthy()
  })

  it('em tela cheia, a primeira OS não tem anterior e Esc fecha', async () => {
    localStorage.setItem('bancada.osPeek', 'full')
    resetPeekModeForTests()
    const { onClose, step } = setup({ index: 0, total: 2 })
    expect(screen.getByRole('button', { name: 'OS anterior' })).toHaveProperty('disabled', true)
    await userEvent.click(screen.getByRole('button', { name: 'Próxima OS' }))
    expect(step).toHaveBeenCalledWith(1)
    fireEvent.keyDown(frame(), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('sem lista (OS aberta pela busca), não mostra a navegação', () => {
    localStorage.setItem('bancada.osPeek', 'center')
    resetPeekModeForTests()
    setup(null)
    expect(screen.queryByRole('button', { name: 'Próxima OS' })).toBeNull()
  })
})

import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button } from './Button'
import { StatusBadge } from './StatusBadge'
import { QueueRow } from './QueueRow'
import { SyncIndicator } from './SyncIndicator'

describe('StatusBadge', () => {
  it('sempre mostra o nome do status, não só a cor', () => {
    render(<StatusBadge status="aguardando-peca" />)
    const badge = screen.getByText('Aguardando peça')
    expect(badge.closest('[data-tone]')).toHaveProperty('dataset.tone', 'blocked')
  })

  it('aceita tom forçado e rótulo de contexto', () => {
    render(
      <StatusBadge status="pronta" tone="alert">
        Pronta há 32 dias
      </StatusBadge>
    )
    expect(screen.getByText('Pronta há 32 dias').closest('[data-tone]')).toHaveProperty(
      'dataset.tone',
      'alert'
    )
  })
})

describe('Button', () => {
  it('é type="button" por padrão e mostra o atalho', () => {
    render(<Button shortcut="F2">Abrir OS</Button>)
    const btn = screen.getByRole('button', { name: /Abrir OS/ })
    expect(btn.getAttribute('type')).toBe('button')
    expect(btn.querySelector('kbd')?.textContent).toBe('F2')
  })
})

describe('QueueRow', () => {
  it('abre a OS com Enter e anuncia atraso sem depender da cor', async () => {
    const onClick = vi.fn()
    render(
      <QueueRow
        numero="MAT-000119"
        status="aguardando-aprovacao"
        cliente="Marina Albuquerque"
        equipamento="Notebook · Dell Inspiron"
        previsao="22/11"
        atrasada
        onClick={onClick}
      />
    )
    const row = screen.getByRole('row')
    row.focus()
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledOnce()
    expect(screen.getByText('(atrasada)')).toBeTruthy()
    expect(screen.getByText('Sem técnico')).toBeTruthy()
  })
})

describe('SyncIndicator', () => {
  it('offline é informativo e mostra o contador de pendências', () => {
    render(<SyncIndicator state="offline" pending={4} />)
    expect(screen.getByText('Sem internet · 4 pendentes')).toBeTruthy()
    expect(screen.getByText('4')).toBeTruthy()
  })

  it('conflito usa singular e plural', () => {
    const { rerender } = render(<SyncIndicator state="conflict" pending={1} />)
    expect(screen.getByText('1 conflito para revisar')).toBeTruthy()
    rerender(<SyncIndicator state="conflict" pending={3} />)
    expect(screen.getByText('3 conflitos para revisar')).toBeTruthy()
  })
})

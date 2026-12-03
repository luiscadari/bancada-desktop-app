import { useState } from 'react'
import { Button, Dialog, Notice, TextField } from '@renderer/ds'
import { useSession } from '@renderer/app/session'
import { invoke } from '@renderer/lib/bridge'

/** Oferecido depois de um login com senha, para a troca rápida no balcão. */
export function CreatePinDialog() {
  const { session, offerPin, dismissPinOffer, signedIn } = useSession()
  const open = !!session && offerPin && !session.hasPin && session.canStoreSecrets
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const mismatch = confirm.length >= pin.length && confirm.length > 0 && confirm !== pin

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (pin !== confirm) {
      setError('Os dois PINs não são iguais. Digite de novo.')
      return
    }
    setBusy(true)
    const r = await invoke('auth:set-pin', { pin })
    setBusy(false)
    if (!r.ok) {
      setError(r.problem.detail)
      return
    }
    signedIn(r.data)
    dismissPinOffer()
  }

  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6)

  return (
    <Dialog
      open={open}
      onClose={dismissPinOffer}
      title="Criar um PIN para este computador"
      description="Com o PIN, você volta ao Bancada aqui sem digitar a senha, inclusive sem internet por até 7 dias."
      width={440}
      footer={
        <>
          <Button onClick={dismissPinOffer}>Agora não</Button>
          <Button
            type="submit"
            form="create-pin"
            variant="primary"
            disabled={busy || pin.length < 4 || confirm.length < 4}
          >
            Criar PIN
          </Button>
        </>
      }
    >
      <form id="create-pin" onSubmit={submit} className="flex flex-col gap-4">
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <TextField
          label="PIN"
          hint="De 4 a 6 números."
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          value={pin}
          onChange={(e) => setPin(digits(e.target.value))}
          className="tracking-[0.4em]"
        />
        <TextField
          label="Repita o PIN"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={confirm}
          onChange={(e) => setConfirm(digits(e.target.value))}
          error={mismatch ? 'Não confere com o PIN acima.' : undefined}
          className="tracking-[0.4em]"
        />
      </form>
    </Dialog>
  )
}

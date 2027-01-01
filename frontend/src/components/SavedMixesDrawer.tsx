import { useEffect, useState } from 'react'
import { Bookmark, Check, Pencil, Trash2, X } from 'lucide-react'
import type { CurrencyCode, SavedMix } from '../types'
import { fmtAmount } from '../utils/format'

export function SavedMixesDrawer({
  open,
  onClose,
  savedMixes,
  currentLabel,
  currentAmounts,
  currentCurrency,
  currentPriips,
  currentEs975,
  currentVol,
  currentEnb,
  onSaveNew,
  onLoadMix,
  onRenameMix,
  onDeleteMix,
}: {
  open: boolean
  onClose: () => void
  savedMixes: SavedMix[]
  currentLabel: string
  currentAmounts: Record<string, number>
  currentCurrency: CurrencyCode
  currentPriips: number
  currentEs975: number
  currentVol: number
  currentEnb?: number
  onSaveNew: (name: string) => void
  onLoadMix: (mix: SavedMix) => void
  onRenameMix: (id: string, name: string) => void
  onDeleteMix: (id: string) => void
}) {
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  // Auto-preselect the first 2 mixes when available so Compare works on click #1
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    savedMixes.length >= 2 ? [savedMixes[0].id, savedMixes[1].id] : []
  )

  useEffect(() => {
    setCompareIds((prev) => {
      const valid = prev.filter((id) => savedMixes.some((m) => m.id === id))
      if (valid.length === 0 && savedMixes.length >= 2) {
        return [savedMixes[0].id, savedMixes[1].id]
      }
      return valid
    })
  }, [savedMixes])

  if (!open) return null

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 2 ? [...prev, id] : [prev[1], id]
    )
  }

  const compared = compareIds
    .map((id) => savedMixes.find((m) => m.id === id))
    .filter(Boolean) as SavedMix[]

  const totalOf = (m: SavedMix) => Object.values(m.amounts).reduce((a, b) => a + b, 0)

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Saved mixes"
    >
      <div
        className="w-full max-w-md h-full bg-[var(--bg-surface)] border-l border-[var(--border-card)] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-card)]">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[var(--brand)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Saved Mixes</h2>
            <span className="text-[11px] text-[var(--text-muted)]">Stored locally · no login</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved mixes"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Save current mix */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const label = newName.trim() || currentLabel
              onSaveNew(label)
              setNewName('')
            }}
            className="card-subtle rounded-2xl p-4 space-y-2.5"
          >
            <div className="text-xs font-medium text-[var(--text-primary)]">Save current mix</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {Object.keys(currentAmounts).length} holdings · {fmtAmount(Object.values(currentAmounts).reduce((a, b) => a + b, 0), currentCurrency)} · PRIIPs {currentPriips}/7 · FRTB 97.5% ES −{currentEs975.toFixed(2)}%
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={currentLabel}
                className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand)]"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl bg-[var(--brand)] text-[var(--on-brand)] text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                Save Mix
              </button>
            </div>
            {currentEnb != null && (
              <div className="text-[10.5px] text-[var(--text-muted)]">
                Annualized vol: {currentVol.toFixed(1)}% · True bets (LW ENB): {currentEnb.toFixed(1)}
              </div>
            )}
          </form>

          {/* Saved list */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                Your Browser Library ({savedMixes.length})
              </span>
              {savedMixes.length >= 2 && (
                <span className="text-[11px] text-[var(--text-muted)]">Select 2 to compare</span>
              )}
            </div>

            {savedMixes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--text-muted)]">
                No saved mixes yet. Save any portfolio above to compare ideas later without creating an account.
              </div>
            ) : (
              savedMixes.map((mix) => {
                const isComp = compareIds.includes(mix.id)
                return (
                  <div
                    key={mix.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      isComp
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)]'
                        : 'border-[var(--border-card)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      {editingId === mix.id ? (
                        <form
                          className="flex gap-1.5 flex-1"
                          onSubmit={(e) => {
                            e.preventDefault()
                            if (editingName.trim()) onRenameMix(mix.id, editingName.trim())
                            setEditingId(null)
                          }}
                        >
                          <input
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                          />
                          <button type="submit" className="p-1 text-[var(--brand)] cursor-pointer" aria-label="Confirm rename">
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Load ${mix.name}, ${fmtAmount(totalOf(mix), mix.currency)}, ${Object.keys(mix.amounts).length} items`}
                          onClick={() => {
                            onLoadMix(mix)
                            onClose()
                          }}
                          className="text-left flex-1 cursor-pointer group"
                        >
                          <div className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand)] transition">
                            {mix.name}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                            {fmtAmount(totalOf(mix), mix.currency)} · {Object.keys(mix.amounts).length} items · PRIIPs {mix.priipsScale}/7
                          </div>
                        </button>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(mix.id)
                            setEditingName(mix.name)
                          }}
                          aria-label={`Rename ${mix.name}`}
                          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCompareIds((p) => p.filter((x) => x !== mix.id))
                            onDeleteMix(mix.id)
                          }}
                          aria-label={`Delete ${mix.name}`}
                          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--accent-coral)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-[var(--border-card)] text-[11px] tabular-nums">
                      <span className="text-[var(--text-secondary)]">
                        97.5% ES: <b className="text-[var(--accent-coral)]">−{mix.es975Pct.toFixed(2)}%</b> · Vol {mix.annVolPct.toFixed(1)}%
                      </span>
                      {savedMixes.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => toggleCompare(mix.id)}
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium cursor-pointer border ${
                            isComp
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                              : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {isComp ? 'Selected' : 'Compare'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Side-by-side compare */}
          {compared.length === 2 && (
            <div className="card-subtle rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">Side-by-Side Comparison</div>
              <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                <div className="text-[var(--text-muted)]" />
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text-primary)] truncate">{compared[0].name}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">{fmtAmount(totalOf(compared[0]), compared[0].currency)}</div>
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text-primary)] truncate">{compared[1].name}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">{fmtAmount(totalOf(compared[1]), compared[1].currency)}</div>
                </div>

                <div className="text-[var(--text-muted)]">PRIIPs (1–7)</div>
                <div>{compared[0].priipsScale} / 7</div>
                <div>{compared[1].priipsScale} / 7</div>

                <div className="text-[var(--text-muted)]">97.5% ES</div>
                <div className="text-[var(--accent-coral)] font-medium">−{compared[0].es975Pct.toFixed(2)}%</div>
                <div className="text-[var(--accent-coral)] font-medium">−{compared[1].es975Pct.toFixed(2)}%</div>

                <div className="text-[var(--text-muted)]">Annual Vol</div>
                <div>{compared[0].annVolPct.toFixed(1)}%</div>
                <div>{compared[1].annVolPct.toFixed(1)}%</div>

                <div className="text-[var(--text-muted)]">True Bets (LW)</div>
                <div>{compared[0].lwEnb != null ? compared[0].lwEnb.toFixed(1) : '—'}</div>
                <div>{compared[1].lwEnb != null ? compared[1].lwEnb.toFixed(1) : '—'}</div>
              </div>
              <p className="text-[10.5px] text-[var(--text-muted)] leading-snug">
                Observational comparison only — lower swings generally trade off upside in strong bull markets.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

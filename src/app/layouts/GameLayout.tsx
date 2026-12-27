import type { ReactNode } from 'react'

export function GameLayout({ children }: { children: ReactNode }) {
  return (
    <main className="relative h-full w-full overflow-hidden bg-night">
      {children}
    </main>
  )
}

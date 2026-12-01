'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { api } from '@/lib/api-client'
import { AppShell } from '@/components/coc/app-shell'
import { SignInScreen } from '@/components/coc/sign-in'
import { SetupScreen, type SetupState } from '@/components/coc/setup'
import { BrandLockup } from '@/components/coc/brand'

type Gate = 'loading' | 'signin' | 'setup' | 'app'

export default function Home() {
  const { status: sessionStatus } = useSession()
  const [setup, setSetup] = useState<SetupState | null>(null)
  const [institution, setInstitution] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    api.get<SetupState & { institution: string | null }>('/api/setup')
      .then((s) => {
        if (cancelled) return
        setSetup(s)
        setInstitution(s.institution ?? null)
      })
      .catch(() => { if (!cancelled) setSetup(null) })
    return () => { cancelled = true }
  }, [])

  // gate is derived, not stored: no effect needed, no cascading renders
  const gate: Gate =
    sessionStatus === 'loading'
      ? 'loading'
      : sessionStatus === 'authenticated'
        ? 'app'
        : // unauthenticated: decide between first-run setup and sign-in
          setup && setup.needed
          ? 'setup'
          : // setup probe failed (e.g. db down): still show sign-in, the API will
            // surface the real error on submit
            'signin'

  if (gate === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-6">
          <BrandLockup size="lg" />
          <div className="h-1 w-40 overflow-hidden rounded-full bg-muted">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-primary/60" />
          </div>
        </div>
      </div>
    )
  }

  if (gate === 'setup' && setup) {
    return <SetupScreen state={setup} onDone={() => setSetup((s) => (s ? { ...s, needed: false } : s))} />
  }

  if (gate === 'signin') {
    return <SignInScreen institution={institution} />
  }

  return <AppShell />
}

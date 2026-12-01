'use client'

// Temporary section scaffolds. Subagent tasks 2-a, 2-b, 2-c, 3-a and 3-b each
// own one of these files and replace the scaffold with the real section.

import { PageHeader } from '../kit'
import { Construction } from 'lucide-react'

export function SectionScaffold({ title, taskId, body }: { title: string; taskId: string; body: string }) {
  return (
    <div className="space-y-4 p-6">
      <PageHeader title={title} />
      <div className="flex items-start gap-3 rounded-lg border border-dashed bg-card px-5 py-8">
        <Construction className="mt-0.5 h-5 w-5 text-muted-foreground" />
        <div>
          <div className="text-sm font-medium">{body}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            Module build in progress under task {taskId}. This scaffold shows honestly rather than
            faking a finished section.
          </div>
        </div>
      </div>
    </div>
  )
}
